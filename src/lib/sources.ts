// Turns whatever the user gives us (typed text, rich paste, a file, a web
// link, an image) into the engine's input: text + hidden regions.

import type { Region, Source } from '../engine/types.ts';

export interface Prepared {
  text: string;
  regions: Region[];
  quotes?: { start: number; end: number }[];
  source: Source;
  /** Short description, e.g. a file name, page title or URL. */
  label?: string;
  pages?: number;
  checkedPages?: number;
}

export type Progress = (stage: 'reading' | 'rendering' | 'ocr' | 'fetching', done?: number, total?: number) => void;

const API_BASE = ((import.meta.env.VITE_API_BASE as string | undefined) ?? '').replace(/\/$/, '');

export async function fromHtml(html: string, label?: string, css: string[] = []): Promise<Prepared> {
  const { analyzeHtml } = await import('./html.ts');
  const r = await analyzeHtml(html, css);
  return { text: r.text, regions: r.regions, quotes: r.quotes, source: 'html', label: label ?? r.title };
}

export async function fromPdf(data: ArrayBuffer, label: string, onProgress?: Progress): Promise<Prepared> {
  const { analyzePdf } = await import('./pdf.ts');
  const r = await analyzePdf(data, (d, t) => onProgress?.('rendering', d, t));
  return { text: r.text, regions: r.regions, source: 'pdf', label: r.title ? `${label} · ${r.title}` : label, pages: r.pages, checkedPages: r.checkedPages };
}

export async function fromImage(img: Blob, label: string, onProgress?: Progress): Promise<Prepared> {
  const { readImageText, shrinkImage } = await import('./ocr.ts');
  const small = await shrinkImage(img);
  const text = await readImageText(small, (_s, p) => onProgress?.('ocr', Math.round(p * 100), 100));
  return { text, regions: [], source: 'image', label };
}

export class UnsupportedFile extends Error {}

export async function fromFile(file: File, onProgress?: Progress): Promise<Prepared> {
  const name = file.name || 'file';
  const type = file.type || '';
  onProgress?.('reading');
  if (type === 'application/pdf' || /\.pdf$/i.test(name)) return fromPdf(await file.arrayBuffer(), name, onProgress);
  if (type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp)$/i.test(name)) return fromImage(file, name, onProgress);
  if (/html?$/.test(type) || /\.(html?|xhtml|eml|mht)$/i.test(name)) return fromHtml(await file.text(), name);
  if (type.startsWith('text/') || /\.(txt|md|markdown|csv|tsv|json|xml|yaml|yml|log|srt|vtt|rtf|tex|ini)$/i.test(name) || !type) {
    const text = await file.text();
    if (/^\s*<(?:!doctype html|html|body|div|p|span)\b/i.test(text)) return fromHtml(text, name);
    return { text, regions: [], source: 'text', label: name };
  }
  throw new UnsupportedFile(name);
}

export interface FetchedPage {
  url: string;
  kind: 'html' | 'text' | 'pdf';
  body: string;
  css: string[];
  truncated: boolean;
}

export class FetchError extends Error {
  code: string;
  constructor(code: string) {
    super(code);
    this.code = code;
  }
}

export async function fetchUrl(url: string): Promise<FetchedPage> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}/api/fetch`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ url }),
    });
  } catch {
    throw new FetchError('network');
  }
  const data = (await res.json().catch(() => ({}))) as Partial<FetchedPage> & { error?: string };
  if (!res.ok || !data.body) throw new FetchError(data.error ?? `http_${res.status}`);
  return { url: data.url ?? url, kind: data.kind ?? 'html', body: data.body, css: data.css ?? [], truncated: Boolean(data.truncated) };
}

export async function fromUrl(url: string, onProgress?: Progress): Promise<Prepared> {
  onProgress?.('fetching');
  const page = await fetchUrl(url);
  if (page.kind === 'pdf') {
    const bin = atob(page.body);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const r = await fromPdf(bytes.buffer, page.url, onProgress);
    return { ...r, source: 'url' };
  }
  if (page.kind === 'text') return { text: page.body, regions: [], source: 'url', label: page.url };
  const r = await fromHtml(page.body, page.url, page.css);
  return { ...r, source: 'url', label: r.label ? `${r.label} · ${page.url}` : page.url };
}

export function looksLikeUrl(s: string): boolean {
  const t = s.trim();
  return /^(https?:\/\/)?[\w-]+(\.[\w-]+)+(:\d+)?(\/\S*)?$/i.test(t) && !/\s/.test(t) && t.length < 2000;
}

export function normalizeUrl(s: string): string {
  const t = s.trim();
  return /^https?:\/\//i.test(t) ? t : `https://${t}`;
}
