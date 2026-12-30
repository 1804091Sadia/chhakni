// Invisible-character analysis: Unicode tag smuggling, variation-selector
// smuggling, zero-width steganography, bidi overrides and stray format chars.
//
// Bangla-aware: ZWJ / ZWNJ next to Bangla (or other Indic / Arabic) letters or
// inside emoji sequences are normal and never reported. This matters: a naive
// "remove all zero-width characters" filter breaks words like RAB (র + ZWJ + ্য).

import type { Finding, Mark, MarkKind, Payload } from './types.ts';

export type InvKind = Exclude<MarkKind, 'lookalike' | 'styled'>;

const ZW = new Set([
  0x200b, 0x2060, 0xfeff, 0x180e, 0x2061, 0x2062, 0x2063, 0x2064, 0x206a, 0x206b, 0x206c, 0x206d, 0x206e, 0x206f, 0x034f,
  0xfff9, 0xfffa, 0xfffb, 0x1d173, 0x1d174, 0x1d175, 0x1d176, 0x1d177, 0x1d178, 0x1d179, 0x1d17a,
]);
const FILLER = new Set([0x115f, 0x1160, 0x3164, 0xffa0, 0x2800, 0x17b4, 0x17b5, 0x1d159]);
const ZWNJ = 0x200c;
const ZWJ = 0x200d;

export const isTag = (c: number) => c >= 0xe0000 && c <= 0xe007f;
export const isVS = (c: number) => (c >= 0xfe00 && c <= 0xfe0f) || (c >= 0xe0100 && c <= 0xe01ef);
const isBidi = (c: number) => (c >= 0x202a && c <= 0x202e) || (c >= 0x2066 && c <= 0x2069);
const isDirMark = (c: number) => c === 0x200e || c === 0x200f || c === 0x061c;
const isPua = (c: number) => (c >= 0xe000 && c <= 0xf8ff) || (c >= 0xf0000 && c <= 0xffffd) || (c >= 0x100000 && c <= 0x10fffd);
const isControl = (c: number) => (c < 0x20 && c !== 9 && c !== 10 && c !== 13) || c === 0x7f || (c >= 0x80 && c <= 0x9f);

/** Scripts where ZWJ / ZWNJ are part of normal spelling. */
function joinerScript(c: number): boolean {
  return (
    (c >= 0x0900 && c <= 0x0dff) || // Devanagari, Bengali, Gurmukhi … Sinhala
    (c >= 0x0600 && c <= 0x06ff) ||
    (c >= 0x0750 && c <= 0x077f) ||
    (c >= 0x08a0 && c <= 0x08ff) ||
    (c >= 0xfb50 && c <= 0xfdff) ||
    (c >= 0xfe70 && c <= 0xfefe) ||
    (c >= 0x0f00 && c <= 0x0fff) ||
    (c >= 0x1000 && c <= 0x109f) ||
    (c >= 0xa8e0 && c <= 0xa8ff)
  );
}

const EMOJI_RE = /\p{Extended_Pictographic}/u;
function emojiish(c: number): boolean {
  return (c >= 0x1f3fb && c <= 0x1f3ff) || c === 0xfe0f || c === 0x20e3 || EMOJI_RE.test(String.fromCodePoint(c));
}

/** Any invisible / format code point (including legitimate joiners). Used by the normaliser. */
export function isFormatChar(c: number): boolean {
  return (
    isTag(c) || isVS(c) || ZW.has(c) || c === ZWNJ || c === ZWJ || FILLER.has(c) || isBidi(c) || isDirMark(c) || c === 0xad || isControl(c)
  );
}

function kindOf(c: number): InvKind | null {
  if (isTag(c)) return 'tag';
  if (isVS(c)) return 'vs';
  if (ZW.has(c) || c === ZWNJ || c === ZWJ) return 'zw';
  if (FILLER.has(c)) return 'filler';
  if (isBidi(c)) return 'bidi';
  if (isDirMark(c)) return 'mark';
  if (c === 0xad) return 'shy';
  if (isPua(c)) return 'pua';
  if (isControl(c)) return 'control';
  return null;
}

const SHORT: Record<number, string> = {
  0x200b: 'ZWSP', 0x200c: 'ZWNJ', 0x200d: 'ZWJ', 0x2060: 'WJ', 0xfeff: 'BOM', 0x180e: 'MVS', 0x034f: 'CGJ', 0x00ad: 'SHY',
  0x202a: 'LRE', 0x202b: 'RLE', 0x202c: 'PDF', 0x202d: 'LRO', 0x202e: 'RLO', 0x2066: 'LRI', 0x2067: 'RLI', 0x2068: 'FSI', 0x2069: 'PDI',
  0x200e: 'LRM', 0x200f: 'RLM', 0x061c: 'ALM', 0x3164: 'HF', 0x115f: 'HF', 0x1160: 'HF', 0xffa0: 'HF', 0x2800: 'BRAILLE',
};

const NAMES: Record<string, string> = {
  ZWSP: 'zero-width space', ZWNJ: 'zero-width non-joiner', ZWJ: 'zero-width joiner', WJ: 'word joiner', BOM: 'zero-width no-break space',
  MVS: 'Mongolian vowel separator', CGJ: 'combining grapheme joiner', SHY: 'soft hyphen', LRE: 'left-to-right embedding',
  RLE: 'right-to-left embedding', PDF: 'pop directional formatting', LRO: 'left-to-right override', RLO: 'right-to-left override',
  LRI: 'left-to-right isolate', RLI: 'right-to-left isolate', FSI: 'first strong isolate', PDI: 'pop directional isolate',
  LRM: 'left-to-right mark', RLM: 'right-to-left mark', ALM: 'Arabic letter mark', HF: 'Hangul filler', BRAILLE: 'braille blank',
  TAG: 'Unicode tag', VS: 'variation selector', PUA: 'private-use character', CTRL: 'control character', FMT: 'invisible format character',
};

/** Short label shown on the pill for an invisible character, e.g. "ZWSP" or "U+E0041". */
export function shortLabel(cp: number): string {
  if (SHORT[cp]) return SHORT[cp];
  if (isTag(cp)) return 'TAG';
  if (isVS(cp)) return 'VS';
  if (isPua(cp)) return 'PUA';
  if (isControl(cp)) return 'CTRL';
  return 'FMT';
}

export function charName(cp: number): string {
  return NAMES[shortLabel(cp)] ?? 'invisible character';
}

export function hex(cp: number): string {
  return 'U+' + cp.toString(16).toUpperCase().padStart(4, '0');
}

interface Cp {
  cp: number;
  i: number;
  len: number;
}

function codePoints(text: string): Cp[] {
  const out: Cp[] = [];
  for (let i = 0; i < text.length; ) {
    const cp = text.codePointAt(i)!;
    const len = cp > 0xffff ? 2 : 1;
    out.push({ cp, i, len });
    i += len;
  }
  return out;
}

const PRINTABLE = /[\p{L}\p{N}\p{P}\p{S}\p{Zs}\n\t]/u;
const LETTER = /\p{L}/u;

/** True when a decoded string looks like real text rather than random bytes. */
export function readable(s: string, minLen = 2): boolean {
  const chars = [...s];
  if (chars.length < minLen) return false;
  let ok = 0;
  let letters = 0;
  for (const ch of chars) {
    if (PRINTABLE.test(ch)) ok++;
    if (LETTER.test(ch)) letters++;
  }
  return ok / chars.length >= 0.9 && letters >= Math.min(3, chars.length);
}

const utf8 = (bytes: number[]): string | null => {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(bytes));
  } catch {
    return null;
  }
};

function decodeTags(run: Cp[]): string {
  let s = '';
  for (const { cp } of run) if (cp >= 0xe0020 && cp <= 0xe007e) s += String.fromCharCode(cp - 0xe0000);
  return s;
}

function decodeVS(run: Cp[]): string | null {
  const bytes = run.map(({ cp }) => (cp <= 0xfe0f ? cp - 0xfe00 : cp - 0xe0100 + 16));
  return utf8(bytes);
}

/** Zero-width binary steganography: two characters as 0/1, optionally a third as a separator. */
function decodeZw(run: Cp[]): string | null {
  const cps = run.map((r) => r.cp);
  const distinct = [...new Set(cps)];
  const tryBits = (chunks: number[][], a: number, b: number, width: number): string | null => {
    const vals: number[] = [];
    for (const ch of chunks) {
      if (ch.length !== width) return null;
      let v = 0;
      for (const c of ch) v = v * 2 + (c === a ? 0 : c === b ? 1 : NaN);
      if (Number.isNaN(v)) return null;
      vals.push(v);
    }
    if (width === 16) return String.fromCharCode(...vals);
    return width === 8 ? utf8(vals) : String.fromCharCode(...vals);
  };
  const best = (cands: (string | null)[]) => cands.find((s) => s !== null && readable(s, 3)) ?? null;

  if (distinct.length === 2 && cps.length % 8 === 0) {
    const chunks: number[][] = [];
    for (let i = 0; i < cps.length; i += 8) chunks.push(cps.slice(i, i + 8));
    return best([tryBits(chunks, distinct[0], distinct[1], 8), tryBits(chunks, distinct[1], distinct[0], 8)]);
  }
  if (distinct.length === 3) {
    for (const sep of distinct) {
      const [a, b] = distinct.filter((d) => d !== sep);
      const chunks: number[][] = [];
      let cur: number[] = [];
      for (const c of cps) {
        if (c === sep) {
          if (cur.length) chunks.push(cur);
          cur = [];
        } else cur.push(c);
      }
      if (cur.length) chunks.push(cur);
      if (chunks.length < 2) continue;
      const width = chunks[0].length;
      if (![7, 8, 16].includes(width) || !chunks.every((c) => c.length === width)) continue;
      const got = best([tryBits(chunks, a, b, width), tryBits(chunks, b, a, width)]);
      if (got) return got;
    }
  }
  return null;
}

const RTL_RE = /[\u{0590}-\u{08FF}\u{FB1D}-\u{FDFF}\u{FE70}-\u{FEFF}]/u;

export interface UnicodeReport {
  findings: Finding[];
  marks: Mark[];
  payloads: Payload[];
  invisibleCount: number;
}

export function analyzeUnicode(text: string): UnicodeReport {
  const cps = codePoints(text);
  const flagged: { c: Cp; kind: InvKind }[] = [];

  for (let k = 0; k < cps.length; k++) {
    const c = cps[k];
    const kind = kindOf(c.cp);
    if (!kind) continue;
    const prev = cps[k - 1]?.cp;
    const next = cps[k + 1]?.cp;
    if (c.cp === 0xfeff && c.i === 0) continue; // byte-order mark at the very start
    if (c.cp === ZWJ || c.cp === ZWNJ) {
      const inv = (x?: number) => x !== undefined && x !== 0xfe0f && kindOf(x) !== null;
      const nearInvisible = inv(prev) || inv(next);
      const nearOk = [prev, next].some((x) => x !== undefined && (joinerScript(x) || emojiish(x)));
      if (nearOk && !nearInvisible) continue;
    }
    if (kind === 'vs') {
      // A single variation selector after a visible character is normal (emoji style, CJK variants).
      const prevVs = prev !== undefined && isVS(prev);
      const nextVs = next !== undefined && isVS(next);
      if (!prevVs && !nextVs) continue;
    }
    flagged.push({ c, kind });
  }

  // Emoji subdivision flags (🏴 + tag letters + cancel tag) are legitimate.
  const legitTag = new Set<number>();
  for (let k = 0; k < cps.length; k++) {
    if (cps[k].cp !== 0x1f3f4) continue;
    let j = k + 1;
    while (j < cps.length && isTag(cps[j].cp) && cps[j].cp !== 0xe007f && j - k <= 8) j++;
    if (j < cps.length && cps[j].cp === 0xe007f && j > k + 1) for (let m = k + 1; m <= j; m++) legitTag.add(cps[m].i);
  }

  const items = flagged.filter((f) => !(f.kind === 'tag' && legitTag.has(f.c.i)));
  const hasRtl = RTL_RE.test(text);
  const marks: Mark[] = [];
  const findings: Finding[] = [];
  const payloads: Payload[] = [];

  // Group into runs of the same family.
  const family = (k: InvKind) => (k === 'zw' || k === 'filler' ? 'zw' : k);
  const runs: { kind: InvKind; items: Cp[] }[] = [];
  for (const it of items) {
    const last = runs[runs.length - 1];
    const lastItem = last?.items[last.items.length - 1];
    if (last && family(last.kind) === family(it.kind) && lastItem && lastItem.i + lastItem.len === it.c.i) last.items.push(it.c);
    else runs.push({ kind: it.kind, items: [it.c] });
  }

  const tagRuns = runs.filter((r) => r.kind === 'tag');
  if (tagRuns.length) {
    const decoded = tagRuns.map((r) => decodeTags(r.items)).filter(Boolean);
    for (const r of tagRuns) {
      const start = r.items[0].i;
      const last = r.items[r.items.length - 1];
      const t = decodeTags(r.items);
      if (t) payloads.push({ start, end: last.i + last.len, via: 'tags', text: t });
    }
    findings.push({
      id: 'smuggle.tags',
      category: 'smuggling',
      severity: 'high',
      spans: tagRuns.map((r) => ({ start: r.items[0].i, end: r.items[r.items.length - 1].i + r.items[r.items.length - 1].len })),
      quote: '',
      decoded: decoded.join(' … ') || undefined,
      hidden: true,
      count: tagRuns.length,
      meta: { chars: tagRuns.reduce((n, r) => n + r.items.length, 0) },
    });
  }

  const vsRuns = runs.filter((r) => r.kind === 'vs' && r.items.length >= 2);
  if (vsRuns.length) {
    const texts: string[] = [];
    let longest = 0;
    for (const r of vsRuns) {
      longest = Math.max(longest, r.items.length);
      const t = decodeVS(r.items);
      const last = r.items[r.items.length - 1];
      if (t && readable(t)) {
        texts.push(t);
        payloads.push({ start: r.items[0].i, end: last.i + last.len, via: 'vs', text: t });
      }
    }
    const sev = texts.length ? 'high' : longest >= 4 ? 'medium' : 'low';
    findings.push({
      id: 'smuggle.vs',
      category: 'smuggling',
      severity: sev,
      spans: vsRuns.map((r) => ({ start: r.items[0].i, end: r.items[r.items.length - 1].i + r.items[r.items.length - 1].len })),
      quote: '',
      decoded: texts.join(' … ') || undefined,
      hidden: true,
      count: vsRuns.length,
      meta: { chars: vsRuns.reduce((n, r) => n + r.items.length, 0) },
    });
  }

  const zwRuns = runs.filter((r) => r.kind === 'zw' || r.kind === 'filler');
  const stego = zwRuns.filter((r) => r.items.length >= 8);
  let stegoReported = false;
  if (stego.length) {
    const texts: string[] = [];
    for (const r of stego) {
      const t = decodeZw(r.items);
      const last = r.items[r.items.length - 1];
      if (t) {
        texts.push(t);
        payloads.push({ start: r.items[0].i, end: last.i + last.len, via: 'zw', text: t });
      }
    }
    const longest = Math.max(...stego.map((r) => r.items.length));
    if (texts.length || longest >= 16) {
      stegoReported = true;
      findings.push({
        id: 'smuggle.zw',
        category: 'smuggling',
        severity: texts.length ? 'high' : 'medium',
        spans: stego.map((r) => ({ start: r.items[0].i, end: r.items[r.items.length - 1].i + r.items[r.items.length - 1].len })),
        quote: '',
        decoded: texts.join(' … ') || undefined,
        hidden: true,
        count: stego.length,
        meta: { chars: stego.reduce((n, r) => n + r.items.length, 0) },
      });
    }
  }

  // Bidi controls: overrides are the dangerous ones ("Trojan Source").
  const bidiItems = items.filter((it) => it.kind === 'bidi');
  const overrides = bidiItems.filter((it) => it.c.cp === 0x202d || it.c.cp === 0x202e);
  if (overrides.length || (bidiItems.length && !hasRtl)) {
    findings.push({
      id: overrides.length ? 'bidi.override' : 'bidi.controls',
      category: 'bidi',
      severity: overrides.length ? 'medium' : 'low',
      spans: bidiItems.slice(0, 50).map((it) => ({ start: it.c.i, end: it.c.i + it.c.len })),
      quote: '',
      count: bidiItems.length,
    });
  }

  // Everything else that is invisible but not part of a smuggling channel.
  const inPayload = (i: number) => payloads.some((p) => i >= p.start && i < p.end) || tagRuns.some((r) => i >= r.items[0].i && i <= r.items[r.items.length - 1].i);
  const loose = items.filter(
    (it) =>
      !inPayload(it.c.i) &&
      it.kind !== 'tag' &&
      it.kind !== 'bidi' &&
      !(it.kind === 'mark' && hasRtl) &&
      it.kind !== 'vs' &&
      !(stegoReported && (it.kind === 'zw' || it.kind === 'filler') && stego.some((r) => r.items.includes(it.c))),
  );
  if (loose.length) {
    const counts = new Map<string, number>();
    for (const it of loose) counts.set(shortLabel(it.c.cp), (counts.get(shortLabel(it.c.cp)) ?? 0) + 1);
    const list = [...counts.entries()].sort((a, b) => b[1] - a[1]);
    // Zero-width characters that split a word (e.g. "ig<ZWSP>nore") are an evasion trick.
    const splitsWord = loose.some((it) => {
      if (it.kind !== 'zw' && it.kind !== 'shy') return false;
      const before = text[it.c.i - 1] ?? '';
      const after = text[it.c.i + it.c.len] ?? '';
      return /[a-z]/i.test(before) && /[a-z]/i.test(after);
    });
    const severe = loose.length >= 20 || (splitsWord && loose.filter((it) => it.kind === 'zw').length >= 2);
    findings.push({
      id: 'invisible.chars',
      category: 'invisible',
      severity: severe ? 'medium' : 'low',
      spans: loose.slice(0, 80).map((it) => ({ start: it.c.i, end: it.c.i + it.c.len })),
      quote: '',
      count: loose.length,
      meta: { list: list.map(([k, n]) => `${k} ×${n}`).join(', '), splits: splitsWord ? 1 : 0 },
    });
  }

  for (const it of items) {
    if (it.kind === 'mark' && hasRtl) continue;
    marks.push({ start: it.c.i, end: it.c.i + it.c.len, kind: it.kind, cp: it.c.cp });
  }

  return { findings, marks, payloads, invisibleCount: items.length };
}
