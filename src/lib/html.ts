// HTML → text + hidden regions, using the browser's real CSS engine.
//
// The HTML is parsed inertly (DOMParser), stripped of scripts, frames and
// every network-loading attribute, then rendered in a sandboxed, script-less
// iframe whose Content-Security-Policy blocks all requests (so tracking
// pixels and data-stealing image links in the content never fire). We then
// walk the rendered text and ask the browser which parts a person could
// actually see.

import type { HiddenReason, Region } from '../engine/types.ts';

export interface Extracted {
  text: string;
  regions: Region[];
  quotes: { start: number; end: number }[];
  title?: string;
}

const BLOCK = new Set([
  'ADDRESS', 'ARTICLE', 'ASIDE', 'BLOCKQUOTE', 'BR', 'DD', 'DETAILS', 'DIV', 'DL', 'DT', 'FIELDSET', 'FIGCAPTION', 'FIGURE',
  'FOOTER', 'FORM', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'HEADER', 'HR', 'LI', 'MAIN', 'NAV', 'OL', 'P', 'PRE', 'SECTION',
  'SUMMARY', 'TABLE', 'TBODY', 'THEAD', 'TFOOT', 'TR', 'TD', 'TH', 'UL', 'CAPTION', 'OPTION', 'LEGEND', 'TEXTAREA',
]);
const DROP = ['script', 'iframe', 'frame', 'frameset', 'object', 'embed', 'applet', 'link', 'base', 'audio', 'video', 'source', 'track', 'portal'];
const URL_ATTRS = ['src', 'srcset', 'href', 'action', 'formaction', 'poster', 'background', 'data', 'ping', 'xlink:href', 'lowsrc', 'dynsrc', 'longdesc', 'manifest', 'codebase', 'cite'];
const CHANNEL_ATTRS = ['alt', 'title', 'aria-label', 'aria-description', 'placeholder'];
const MAX_HTML = 4_000_000;

const CSP = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; media-src 'none'; frame-src 'none'";

function stripUrls(css: string): string {
  return css.replace(/@import[^;]+;?/gi, '').replace(/url\s*\([^)]*\)/gi, 'none').replace(/expression\s*\(/gi, '(');
}

interface Rgba {
  r: number;
  g: number;
  b: number;
  a: number;
}

function parseColor(s: string | null | undefined): Rgba | null {
  if (!s) return null;
  if (s === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
  const m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/i.exec(s.trim());
  if (!m) return null;
  let a = 1;
  if (m[4] !== undefined) a = m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
  return { r: +m[1], g: +m[2], b: +m[3], a };
}

function lum({ r, g, b }: Rgba): number {
  const f = (c: number) => {
    const x = c / 255;
    return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

function blend(fg: Rgba, bg: Rgba): Rgba {
  const a = fg.a;
  return { r: fg.r * a + bg.r * (1 - a), g: fg.g * a + bg.g * (1 - a), b: fg.b * a + bg.b * (1 - a), a: 1 };
}

function contrast(a: Rgba, b: Rgba): number {
  const la = lum(a);
  const lb = lum(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Collect text from places people rarely see: comments, alt/title text, meta tags, hidden inputs. */
function channels(doc: Document): { text: string; reason: HiddenReason; where: string }[] {
  const out: { text: string; reason: HiddenReason; where: string }[] = [];
  const seen = new Set<string>();
  const push = (text: string, reason: HiddenReason, where: string) => {
    const t = text.replace(/\s+/g, ' ').trim();
    if (t.length < 3 || seen.has(t)) return;
    seen.add(t);
    out.push({ text: t.slice(0, 4000), reason, where });
  };
  const walker = doc.createTreeWalker(doc, NodeFilter.SHOW_COMMENT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) push(n.nodeValue ?? '', 'comment', '<!-- -->');
  const title = doc.querySelector('title')?.textContent;
  if (title) push(title, 'meta', '<title>');
  for (const m of doc.querySelectorAll('meta[content]')) {
    const name = (m.getAttribute('name') || m.getAttribute('property') || '').toLowerCase();
    if (/description|keywords|title|summary|abstract|author/.test(name)) push(m.getAttribute('content') ?? '', 'meta', `<meta ${name}>`);
  }
  for (const el of doc.querySelectorAll(CHANNEL_ATTRS.map((a) => `[${a}]`).join(','))) {
    for (const a of CHANNEL_ATTRS) {
      const v = el.getAttribute(a);
      if (v) push(v, 'attribute', `<${el.tagName.toLowerCase()} ${a}>`);
    }
  }
  for (const el of doc.querySelectorAll('input[type=hidden][value], template')) {
    const v = el.tagName === 'TEMPLATE' ? el.innerHTML.replace(/<[^>]+>/g, ' ') : el.getAttribute('value') ?? '';
    push(v, 'attribute', `<${el.tagName.toLowerCase()}>`);
  }
  return out;
}

function sanitize(doc: Document, extraCss: string[]): void {
  for (const sel of DROP) doc.querySelectorAll(sel).forEach((n) => n.remove());
  doc.querySelectorAll('meta[http-equiv]').forEach((n) => n.remove());
  for (const el of doc.querySelectorAll('*')) {
    for (const attr of [...el.attributes]) {
      const name = attr.name.toLowerCase();
      if (name.startsWith('on') || URL_ATTRS.includes(name)) el.removeAttribute(attr.name);
      else if (name === 'style') el.setAttribute('style', stripUrls(attr.value));
    }
  }
  doc.querySelectorAll('style').forEach((s) => (s.textContent = stripUrls(s.textContent ?? '')));
  const head = doc.head ?? doc.documentElement.insertBefore(doc.createElement('head'), doc.body);
  for (const css of extraCss) {
    const s = doc.createElement('style');
    s.textContent = stripUrls(css);
    head.prepend(s);
  }
  const meta = doc.createElement('meta');
  meta.setAttribute('http-equiv', 'Content-Security-Policy');
  meta.setAttribute('content', CSP);
  head.prepend(meta);
}

function render(html: string): Promise<{ frame: HTMLIFrameElement; win: Window; doc: Document }> {
  return new Promise((resolve, reject) => {
    const frame = document.createElement('iframe');
    frame.setAttribute('sandbox', 'allow-same-origin');
    frame.setAttribute('aria-hidden', 'true');
    frame.tabIndex = -1;
    frame.style.cssText = 'position:fixed;left:-12000px;top:0;width:1200px;height:900px;border:0;opacity:0;pointer-events:none;';
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      const win = frame.contentWindow;
      const doc = frame.contentDocument;
      if (!win || !doc) {
        frame.remove();
        reject(new Error('render failed'));
        return;
      }
      resolve({ frame, win, doc });
    };
    frame.addEventListener('load', () => setTimeout(finish, 30));
    setTimeout(finish, 4000);
    frame.srcdoc = html;
    document.body.appendChild(frame);
  });
}

export async function analyzeHtml(source: string, extraCss: string[] = []): Promise<Extracted> {
  const html = source.length > MAX_HTML ? source.slice(0, MAX_HTML) : source;
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  const title = parsed.querySelector('title')?.textContent?.trim() || undefined;
  const chans = channels(parsed);
  sanitize(parsed, extraCss);
  const { frame, win, doc } = await render('<!doctype html>' + parsed.documentElement.outerHTML);

  try {
    const cache = new Map<Element, HiddenReason | null>();
    const white: Rgba = { r: 255, g: 255, b: 255, a: 1 };

    const bgOf = (el: Element | null): Rgba | null => {
      for (let e = el; e; e = e.parentElement) {
        const cs = win.getComputedStyle(e);
        if (cs.backgroundImage && cs.backgroundImage !== 'none') return null; // gradients: can't judge
        const c = parseColor(cs.backgroundColor);
        if (c && c.a >= 0.5) return c;
      }
      return white;
    };

    const own = (el: Element): HiddenReason | null => {
      const cs = win.getComputedStyle(el);
      if (cs.display === 'none') return 'display-none';
      if (cs.visibility === 'hidden' || cs.visibility === 'collapse') return 'invisible';
      if (parseFloat(cs.opacity) < 0.05) return 'transparent';
      if (cs.contentVisibility === 'hidden') return 'display-none';
      const clip = cs.clip || '';
      if (/rect\(\s*0(?:px)?[\s,]+0(?:px)?[\s,]+0(?:px)?[\s,]+0(?:px)?\s*\)/.test(clip) || /inset\(\s*(?:50|100)%/.test(cs.clipPath) || cs.clipPath === 'circle(0px at 50% 50%)') {
        return 'clipped';
      }
      const rect = el.getBoundingClientRect();
      if (rect.right < -40 || rect.bottom < -40 || rect.left > 20000 || rect.top > 200000) return 'offscreen';
      if (parseFloat(cs.textIndent) < -400) return 'offscreen';
      const overflowHidden = cs.overflow !== 'visible' || cs.overflowX !== 'visible' || cs.overflowY !== 'visible';
      if (overflowHidden && (rect.width < 2 || rect.height < 2) && el.textContent?.trim()) return 'clipped';
      if (/scale\(\s*0(?:\.0\d*)?\s*[,)]|matrix\(\s*0(?:\.0\d*)?,\s*0,\s*0,\s*0(?:\.0\d*)?/.test(cs.transform) && el.textContent?.trim()) return 'clipped';
      return null;
    };

    const hiddenReason = (el: Element): HiddenReason | null => {
      if (cache.has(el)) return cache.get(el)!;
      const parent = el.parentElement;
      const r = (parent && parent !== doc.documentElement ? hiddenReason(parent) : null) ?? own(el);
      cache.set(el, r);
      return r;
    };

    const textHidden = (el: Element): HiddenReason | null => {
      const r = hiddenReason(el);
      if (r) return r;
      const cs = win.getComputedStyle(el);
      if (parseFloat(cs.fontSize) < 3) return 'tiny';
      const fg = parseColor(cs.color);
      const fill = parseColor(cs.getPropertyValue('-webkit-text-fill-color'));
      if ((fill && fill.a < 0.08) || (fg && fg.a < 0.08)) return 'transparent';
      if (cs.textShadow && cs.textShadow !== 'none') return null;
      const stroke = parseFloat(cs.getPropertyValue('-webkit-text-stroke-width') || '0');
      if (stroke > 0) return null;
      const bg = bgOf(el);
      if (fg && bg && contrast(blend(fg, bg), bg) < 1.3) return 'same-color';
      return null;
    };

    let text = '';
    const regions: Region[] = [];
    const quotes: { start: number; end: number }[] = [];
    const nl = () => {
      if (text.endsWith(' ')) {
        text = text.slice(0, -1);
        for (const r of regions) if (r.end > text.length) r.end = text.length;
      }
      if (text && !text.endsWith('\n')) text += '\n';
    };
    const body = doc.body ?? doc.documentElement;
    const SKIP = new Set(['STYLE', 'SCRIPT', 'TEMPLATE', 'HEAD', 'TITLE']);
    const walker = doc.createTreeWalker(body, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
      acceptNode: (node) =>
        node.nodeType === 1 && SKIP.has((node as Element).tagName) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
    });
    let nodes = 0;
    const blockStack: Element[] = [];

    for (let n = walker.nextNode(); n && nodes < 40000; n = walker.nextNode()) {
      // close blocks we have left
      while (blockStack.length && !blockStack[blockStack.length - 1].contains(n)) {
        blockStack.pop();
        nl();
      }
      if (n.nodeType === 1) {
        const el = n as Element;
        const tag = el.tagName;
        if (BLOCK.has(tag)) {
          nl();
          if (tag === 'BR' || tag === 'HR') continue;
          blockStack.push(el);
        }
        continue;
      }
      const parent = n.parentElement;
      if (!parent) continue;
      nodes++;
      const pre = win.getComputedStyle(parent).whiteSpace.startsWith('pre');
      let t = n.nodeValue ?? '';
      if (!pre) t = t.replace(/[\t\n\r\f ]+/g, ' ');
      if (!t.trim()) {
        if (t && text && !text.endsWith(' ') && !text.endsWith('\n')) text += ' ';
        continue;
      }
      if (!pre && (text.endsWith(' ') || text.endsWith('\n') || !text)) t = t.replace(/^ /, '');
      const reason = textHidden(parent);
      const start = text.length;
      text += t;
      if (parent.closest('pre, code, blockquote, q, kbd, samp, tt, cite')) {
        const lq = quotes[quotes.length - 1];
        if (lq && /^\s*$/.test(text.slice(lq.end, start))) lq.end = text.length;
        else quotes.push({ start, end: text.length });
      }
      if (reason) {
        const last = regions[regions.length - 1];
        const gap = last ? text.slice(last.end, start) : '';
        if (last && last.reason === reason && /^\s*$/.test(gap)) last.end = text.length;
        else regions.push({ start, end: text.length, reason, where: `<${parent.tagName.toLowerCase()}>` });
      }
    }

    const clamp = (r: Region) => ({ ...r, start: Math.min(r.start, text.length), end: Math.min(r.end, text.length) });
    const out: Region[] = regions.map(clamp).filter((r) => r.end > r.start);

    if (chans.length) {
      text = text.trimEnd() + '\n\n';
      for (const c of chans) {
        const start = text.length;
        text += c.text;
        out.push({ start, end: text.length, reason: c.reason, where: c.where });
        text += '\n';
      }
    }
    return { text: text.trimEnd(), regions: out, quotes, title };
  } finally {
    frame.remove();
  }
}

/** Does pasted rich text carry anything beyond the plain text (styles, hidden parts, comments)? */
export function htmlWorthScanning(html: string): boolean {
  return /<(?:[a-z][\w-]*)[^>]*\s(?:style|hidden|class|aria-hidden|alt|title)=|<!--|<style|<font/i.test(html);
}
