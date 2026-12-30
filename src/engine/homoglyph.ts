// Look-alike letters. "ignоre" (with a Cyrillic о) reads the same to people
// and to most AI models, but slips past simple keyword filters.

import { CONFUSABLE } from './normalize.ts';
import type { Finding, Mark } from './types.ts';

const WORD = /[\p{L}\p{M}]+/gu;
const LATIN = /\p{Script=Latin}/u;
const FOREIGN = /[\p{Script=Cyrillic}\p{Script=Greek}\p{Script=Armenian}]/u;
const SENSITIVE = /^(?:ignore|instructions?|system|prompt|password|admin|paypal|apple|google|microsoft|amazon|facebook|whatsapp|login|verify|account|bank|bkash|nagad|rocket|secure|support|openai|chatgpt|claude|gemini)$/;
const FOREIGN_G = /[\p{Script=Cyrillic}\p{Script=Greek}\p{Script=Armenian}]/gu;

function isStyled(cp: number): boolean {
  return (
    (cp >= 0x1d400 && cp <= 0x1d7ff) || // mathematical alphanumerics 𝐢𝐠𝐧𝐨𝐫𝐞
    (cp >= 0xff21 && cp <= 0xff3a) || // fullwidth A-Z
    (cp >= 0xff41 && cp <= 0xff5a) || // fullwidth a-z
    (cp >= 0x24b6 && cp <= 0x24e9) || // circled letters
    (cp >= 0x1f130 && cp <= 0x1f189) || // squared / negative letters
    (cp >= 0x1d00 && cp <= 0x1d2b) // small capitals
  );
}

export interface HomoglyphReport {
  findings: Finding[];
  marks: Mark[];
}

export function analyzeHomoglyphs(text: string): HomoglyphReport {
  const marks: Mark[] = [];
  const words: string[] = [];
  let count = 0;
  const spans: { start: number; end: number }[] = [];

  // Mostly-Latin text? Then whole words written in look-alike Cyrillic are suspicious too.
  let latin = 0;
  let foreign = 0;
  for (const ch of text.slice(0, 20000)) {
    if (LATIN.test(ch)) latin++;
    else if (FOREIGN.test(ch)) foreign++;
  }
  const latinText = latin > foreign * 4;

  for (const m of text.matchAll(WORD)) {
    const w = m[0];
    if (!FOREIGN.test(w)) continue;
    const mixed = LATIN.test(w);
    const folded = [...w.toLowerCase()].map((c) => CONFUSABLE[c] ?? '?').join('');
    // A whole word in Cyrillic is normal (language names, quotes); only flag it when it imitates a sensitive Latin word.
    if (!mixed && !(latinText && SENSITIVE.test(folded))) continue;
    count++;
    if (words.length < 4) words.push(w);
    const base = m.index ?? 0;
    spans.push({ start: base, end: base + w.length });
    for (const f of w.matchAll(FOREIGN_G)) {
      const at = base + (f.index ?? 0);
      const to = CONFUSABLE[f[0].toLowerCase()];
      marks.push({ start: at, end: at + f[0].length, kind: 'lookalike', cp: f[0].codePointAt(0)!, to });
    }
  }

  const findings: Finding[] = [];
  if (count) {
    findings.push({
      id: 'homoglyph.mixed',
      category: 'homoglyph',
      severity: 'medium',
      spans: spans.slice(0, 60),
      quote: words.join(', '),
      count,
    });
  }

  let styled = 0;
  const styledSpans: { start: number; end: number }[] = [];
  for (let i = 0; i < text.length; ) {
    const cp = text.codePointAt(i)!;
    const len = cp > 0xffff ? 2 : 1;
    if (isStyled(cp)) {
      styled++;
      marks.push({ start: i, end: i + len, kind: 'styled', cp, to: String.fromCodePoint(cp).normalize('NFKC') });
      const last = styledSpans[styledSpans.length - 1];
      if (last && last.end === i) last.end = i + len;
      else styledSpans.push({ start: i, end: i + len });
    }
    i += len;
  }
  if (styled >= 4) {
    findings.push({
      id: 'homoglyph.styled',
      category: 'homoglyph',
      severity: 'low',
      spans: styledSpans.slice(0, 40),
      quote: styledSpans
        .slice(0, 2)
        .map((s) => text.slice(s.start, s.end))
        .join(' '),
      count: styled,
    });
  }
  return { findings, marks };
}
