// PDF → text + hidden regions with PDF.js, entirely in the browser.
//
// The trick: render each page to a canvas, then check every piece of text in
// the PDF's text layer for actual ink at its position. Text that exists for
// machines (copy-paste, AI readers) but leaves no visible mark on the page is
// hidden text: white-on-white, invisible render mode, covered, microscopic or
// placed outside the page. This is how "give a positive review" prompts were
// hidden in real research papers.

import type { Region } from '../engine/types.ts';

export interface PdfResult {
  text: string;
  regions: Region[];
  pages: number;
  checkedPages: number;
  title?: string;
}

const SCALE = 1.5;
const MAX_PAGES = 150;
const INK_PAGES = 60;

type Pdfjs = typeof import('pdfjs-dist');
let lib: Promise<Pdfjs> | null = null;

async function pdfjs(): Promise<Pdfjs> {
  if (!lib) {
    lib = (async () => {
      const mod = await import('pdfjs-dist');
      const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
      mod.GlobalWorkerOptions.workerSrc = worker.default;
      return mod;
    })();
  }
  return lib;
}

interface Item {
  str: string;
  transform: number[];
  width: number;
  height: number;
  hasEOL?: boolean;
}

/** Fraction of pixels in a box that differ clearly from the box's background. */
function inkRatio(img: ImageData, x0: number, y0: number, w: number, h: number): number {
  const W = img.width;
  const H = img.height;
  const xa = Math.max(0, Math.floor(x0));
  const ya = Math.max(0, Math.floor(y0));
  const xb = Math.min(W, Math.ceil(x0 + w));
  const yb = Math.min(H, Math.ceil(y0 + h));
  if (xb - xa < 1 || yb - ya < 1) return 1;
  const hist = new Uint32Array(32);
  const lums: number[] = [];
  const d = img.data;
  const step = (xb - xa) * (yb - ya) > 40000 ? 2 : 1;
  for (let y = ya; y < yb; y += step) {
    for (let x = xa; x < xb; x += step) {
      const i = (y * W + x) * 4;
      const a = d[i + 3] / 255;
      // composite over white (unpainted canvas is transparent)
      const l = ((0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) * a + 255 * (1 - a)) / 255;
      lums.push(l);
      hist[Math.min(31, Math.floor(l * 32))]++;
    }
  }
  let mode = 0;
  for (let k = 1; k < 32; k++) if (hist[k] > hist[mode]) mode = k;
  const bg = (mode + 0.5) / 32;
  let ink = 0;
  for (const l of lums) if (Math.abs(l - bg) > 0.14) ink++;
  return ink / lums.length;
}

export async function analyzePdf(data: ArrayBuffer, onProgress?: (done: number, total: number) => void): Promise<PdfResult> {
  const P = await pdfjs();
  const task = P.getDocument({
    data: new Uint8Array(data),
    useSystemFonts: true,
    standardFontDataUrl: '/pdfjs/standard_fonts/',
    wasmUrl: '/pdfjs/wasm/',
    stopAtErrors: false,
  });
  const doc = await task.promise;

  const pages = Math.min(doc.numPages, MAX_PAGES);
  let text = '';
  const regions: Region[] = [];
  let checked = 0;

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  for (let p = 1; p <= pages; p++) {
    onProgress?.(p - 1, pages);
    const page = await doc.getPage(p);
    const viewport = page.getViewport({ scale: SCALE });
    const content = await page.getTextContent();
    const items = (content.items as unknown[]).filter((it): it is Item => typeof (it as Item).str === 'string');

    let img: ImageData | null = null;
    if (p <= INK_PAGES && ctx && items.some((i) => i.str.trim())) {
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      try {
        await page.render({ canvas, viewport }).promise;
        img = ctx.getImageData(0, 0, canvas.width, canvas.height);
        checked++;
      } catch {
        img = null;
      }
    }

    if (p > 1) text += '\n\n';
    for (const it of items) {
      const s = it.str;
      if (!s) {
        if (it.hasEOL) text += '\n';
        continue;
      }
      const tx = P.Util.transform(viewport.transform, it.transform);
      const fontPx = Math.hypot(tx[2], tx[3]);
      const fontPt = fontPx / SCALE;
      const widthPx = Math.abs(it.width * SCALE);
      const left = tx[4];
      const top = tx[5] - fontPx * 0.82;
      let reason: Region['reason'] | null = null;
      if (s.trim()) {
        if (fontPt > 0 && fontPt < 1.6) reason = 'pdf-tiny';
        else if (left > viewport.width || left + widthPx < 0 || tx[5] < 0 || top > viewport.height) reason = 'pdf-offpage';
        else if (img && widthPx >= 2 && fontPx >= 3 && inkRatio(img, left, top, widthPx, fontPx) < 0.006) reason = 'pdf-invisible';
      }
      const start = text.length;
      text += s;
      if (reason) {
        const last = regions[regions.length - 1];
        const gap = last ? text.slice(last.end, start) : 'x';
        if (last && last.reason === reason && last.where === `page ${p}` && /^\s*$/.test(gap)) last.end = text.length;
        else regions.push({ start, end: text.length, reason, where: `page ${p}` });
      }
      if (it.hasEOL) text += '\n';
    }

    // Annotations (sticky notes, form fields) carry text too.
    try {
      const annots = await page.getAnnotations();
      for (const a of annots as { contentsObj?: { str?: string }; contents?: string; fieldValue?: unknown }[]) {
        const c = (a.contentsObj?.str ?? a.contents ?? (typeof a.fieldValue === 'string' ? a.fieldValue : '')).trim();
        if (c.length < 3) continue;
        text += '\n';
        const start = text.length;
        text += c;
        regions.push({ start, end: text.length, reason: 'pdf-annotation', where: `page ${p}` });
      }
    } catch {
      /* ignore */
    }
    page.cleanup();
  }

  // Metadata fields are invisible on the page but read by many tools.
  let title: string | undefined;
  try {
    const meta = await doc.getMetadata();
    const info = (meta.info ?? {}) as Record<string, unknown>;
    title = typeof info.Title === 'string' ? info.Title : undefined;
    const fields = ['Title', 'Subject', 'Keywords', 'Author'].map((k) => info[k]).filter((v): v is string => typeof v === 'string' && v.trim().length >= 3);
    if (fields.length) {
      text += '\n\n';
      for (const f of fields) {
        const start = text.length;
        text += f.trim();
        regions.push({ start, end: text.length, reason: 'pdf-meta', where: 'metadata' });
        text += '\n';
      }
    }
  } catch {
    /* ignore */
  }

  onProgress?.(pages, pages);
  const total = doc.numPages;
  canvas.width = canvas.height = 0;
  await task.destroy();
  const final = text.trimEnd();
  const clamped = regions.map((r) => ({ ...r, end: Math.min(r.end, final.length) })).filter((r) => r.end > r.start);
  return { text: final, regions: clamped, pages: total, checkedPages: checked, title };
}
