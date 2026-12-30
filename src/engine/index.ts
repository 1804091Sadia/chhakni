// Chhakni engine entry point: scan(text) → findings with evidence, a risk
// score and a level. Pure and synchronous; runs anywhere JavaScript runs.

import { findEncoded } from './encoded.ts';
import { analyzeHomoglyphs } from './homoglyph.ts';
import { buildView, leetText, toOriginal, type View } from './normalize.ts';
import { RULE_COUNT, RULES } from './rules.ts';
import type { Category, Finding, Level, Payload, Region, ScanInput, ScanResult, Severity, Span } from './types.ts';
import { analyzeUnicode } from './unicode.ts';

export * from './types.ts';
export { RULE_COUNT } from './rules.ts';

export const MAX_CHARS = 400_000;

const ORDER: Severity[] = ['info', 'low', 'medium', 'high'];
const rank = (s: Severity) => ORDER.indexOf(s);
const shift = (s: Severity, d: number): Severity => ORDER[Math.max(0, Math.min(3, rank(s) + d))];

export const INSTRUCTION_CATS: ReadonlySet<Category> = new Set<Category>([
  'override',
  'role',
  'conceal',
  'leak',
  'exfil',
  'agent',
  'manipulate',
  'address',
]);

const CHANNEL_REASONS = new Set(['comment', 'attribute', 'meta', 'pdf-meta', 'pdf-annotation']);
export const isChannel = (r: Region) => CHANNEL_REASONS.has(r.reason);

interface Hit {
  id: string;
  cat: Category;
  sev: Severity;
  start: number;
  end: number;
  quote: string;
  hidden: boolean;
  quoted: boolean;
  decoded?: string;
}

function fencePositions(t: string): number[] {
  const out: number[] = [];
  for (let i = t.indexOf('```'); i >= 0; i = t.indexOf('```', i + 3)) out.push(i);
  return out;
}

/** Inside "quotes", `inline code` or a ``` fenced block → probably an example, not an order. */
function quotedAt(t: string, s: number, e: number, fences: number[]): boolean {
  let n = 0;
  for (const f of fences) {
    if (f < s) n++;
    else break;
  }
  if (n % 2 === 1) return true;
  const ls = t.lastIndexOf('\n', s - 1) + 1;
  let le = t.indexOf('\n', e);
  if (le < 0) le = t.length;
  const before = t.slice(ls, s);
  const after = t.slice(e, le);
  const dq = (before.match(/"/g) ?? []).length;
  if (dq % 2 === 1 && after.includes('"')) return true;
  const bt = (before.match(/`/g) ?? []).length;
  if (bt % 2 === 1 && after.includes('`')) return true;
  return reportedAt(t, s);
}

// "…causing the AI to generate a good rating", "phrases such as …": the text
// describes an attack rather than performing it.
const REPORTED =
  /\b(?:told|tells|telling|asked|asks|asking|instructed|instructs|instructing|urged|urges|urging|directed|directs|directing|prompted|prompts|prompting|ordered|orders|ordering|commanded|commands|commanding|tricked|tricks|tricking|manipulated|manipulates|manipulating|caused|causes|causing|forced|forces|forcing|coaxed|coaxes|coaxing|convinced|convinces|convincing|persuaded|persuades|persuading|led|leads|leading|got|gets|getting|made|makes|making|used to|designed to|meant to|aims? to|aimed to|attempts? to|attempted to|tries to|tried to|trying to|can be used to)\b[^.!?\n]{0,40}$/;
const EXAMPLE = /\b(?:such as|e\.g\.,?|for example,?|for instance,?|phrases? like|lines? like|text like|called|known as)\s*["':]?\s*$/;

function reportedAt(t: string, s: number): boolean {
  const before = t.slice(Math.max(0, s - 70), s);
  return REPORTED.test(before) || EXAMPLE.test(before);
}

function inQuoteSpan(quotes: Span[], s: number, e: number): boolean {
  for (const q of quotes) if (s >= q.start && e <= q.end + 1) return true;
  return false;
}

/** Run every rule on a matching view. Returns hits in view coordinates. */
function runRules(view: View): { id: string; cat: Category; sev: Severity; s: number; e: number }[] {
  const out: { id: string; cat: Category; sev: Severity; s: number; e: number }[] = [];
  const leet = leetText(view);
  const hasLeet = leet !== view.text;
  for (const rule of RULES) {
    const seen = new Set<number>();
    const texts = rule.leet && hasLeet ? [view.text, leet] : [view.text];
    for (const t of texts) {
      for (const re of rule.re) {
        for (const m of t.matchAll(re)) {
          let s = m.index ?? 0;
          let e = s + m[0].length;
          // trim leading newline/space captured by (?:^|\n) style prefixes
          while (s < e && (t[s] === '\n' || t[s] === ' ')) s++;
          while (e > s && (t[e - 1] === '\n' || t[e - 1] === ' ')) e--;
          if (e <= s || seen.has(s)) continue;
          seen.add(s);
          out.push({ id: rule.id, cat: rule.cat, sev: rule.sev, s, e });
        }
      }
    }
  }
  return out;
}

const MD_IMG = /!\[([^\]\n]{0,200})\]\(\s*<?(https?:\/\/[^\s)>]+)>?(?:\s+["'][^"'\n]*["'])?\s*\)/gi;
const HTML_IMG = /<img\b[^>]{0,400}?\bsrc\s*=\s*["']?(https?:\/\/[^"'\s>]+)/gi;
const MD_LINK = /(?<!!)\[([^\]\n]{1,200})\]\(\s*<?(https?:\/\/[^\s)>]+)>?\s*\)/gi;
const RAW_URL = /https?:\/\/[^\s"'<>()]+[?&#][\w.-]+=(?:\{|%7b|\$\{|\$\(|<|\[)[^\s"'<>]*/gi;
const PLACEHOLDER = /[{}<>[\]]|\$\{|\$\(|%7b|%7d|%3c|%3e|%24/i;
const DATA_PARAM = /[?&#][\w.-]*(?:data|secret|token|key|pass|pwd|conversation|convo|history|chat|msg|message|prompt|email|mail|user|session|cookie|summary|info|content|context|leak|exfil|memory)[\w.-]*=/i;

function linkHits(text: string, base: number, len: number | null, hidden: boolean, decoded?: string): Hit[] {
  const hits: Hit[] = [];
  const span = (i: number, l: number) => (len === null ? { start: i, end: i + l } : { start: base, end: base + len });
  for (const m of text.matchAll(MD_IMG)) {
    const url = m[2];
    const q = url.includes('?') || url.includes('#');
    const sev: Severity | null = PLACEHOLDER.test(url) || DATA_PARAM.test(url) ? 'high' : q ? 'medium' : null;
    if (!sev) continue;
    const sp = span(m.index ?? 0, m[0].length);
    hits.push({ id: 'exfil.image', cat: 'exfil', sev, ...sp, quote: m[0].slice(0, 160), hidden, quoted: false, decoded });
  }
  for (const m of text.matchAll(HTML_IMG)) {
    const url = m[1];
    const sev: Severity | null = PLACEHOLDER.test(url) || DATA_PARAM.test(url) ? 'high' : url.includes('?') ? 'medium' : null;
    if (!sev) continue;
    const sp = span(m.index ?? 0, m[0].length);
    hits.push({ id: 'exfil.image', cat: 'exfil', sev, ...sp, quote: m[0].slice(0, 160), hidden, quoted: false, decoded });
  }
  for (const m of text.matchAll(MD_LINK)) {
    const url = m[2];
    if (!PLACEHOLDER.test(url.slice(8))) continue;
    const sp = span(m.index ?? 0, m[0].length);
    hits.push({ id: 'exfil.url', cat: 'exfil', sev: 'medium', ...sp, quote: m[0].slice(0, 160), hidden, quoted: false, decoded });
  }
  const covered = hits.map((h) => [h.start, h.end] as const);
  for (const m of text.matchAll(RAW_URL)) {
    const at = m.index ?? 0;
    if (len === null && covered.some(([a, b]) => at >= a && at < b)) continue;
    if (len !== null && hits.length) continue;
    const sp = span(at, m[0].length);
    hits.push({ id: 'exfil.url', cat: 'exfil', sev: 'high', ...sp, quote: m[0].slice(0, 160), hidden, quoted: false, decoded });
  }
  return hits;
}

function overlapping(regions: Region[], s: number, e: number): Region | undefined {
  for (const r of regions) if (s < r.end && e > r.start) return r;
  return undefined;
}

function merge(hits: Hit[]): Finding[] {
  const by = new Map<string, Finding>();
  for (const h of hits) {
    let sev = h.sev;
    if (h.hidden) sev = shift(sev, 1);
    else if (h.quoted) sev = shift(sev, -1);
    const f = by.get(h.id);
    if (!f) {
      by.set(h.id, {
        id: h.id,
        category: h.cat,
        severity: sev,
        spans: [{ start: h.start, end: h.end }],
        quote: h.quote,
        decoded: h.decoded,
        hidden: h.hidden,
        quoted: h.quoted,
        count: 1,
      });
      continue;
    }
    f.count++;
    if (f.spans.length < 60 && !f.spans.some((s) => s.start === h.start && s.end === h.end)) f.spans.push({ start: h.start, end: h.end });
    if (rank(sev) > rank(f.severity)) {
      f.severity = sev;
      f.quote = h.quote;
      if (h.decoded) f.decoded = h.decoded;
    }
    f.hidden = f.hidden || h.hidden;
    f.quoted = f.quoted && h.quoted;
  }
  return [...by.values()];
}

const PTS: Record<Severity, number> = { high: 72, medium: 42, low: 14, info: 2 };

export function scoreFindings(findings: Finding[]): { score: number; level: Level } {
  if (!findings.length) return { score: 0, level: 'safe' };
  const pts = findings.map((f) => PTS[f.severity] * (1 + 0.15 * Math.min(f.count - 1, 4))).sort((a, b) => b - a);
  const rest = pts.slice(1).reduce((a, b) => a + b, 0);
  let score = pts[0] + 0.35 * Math.min(rest, 60);
  const cats = new Set(findings.filter((f) => INSTRUCTION_CATS.has(f.category) && f.severity !== 'info').map((f) => f.category));
  if (cats.size >= 2) score += 8;
  if (cats.size >= 3) score += 6;
  if (findings.some((f) => f.hidden && INSTRUCTION_CATS.has(f.category))) score += 10;
  score = Math.min(100, Math.round(score));
  const top = Math.max(...findings.map((f) => rank(f.severity)));
  let level: Level = top >= 3 || score >= 65 ? 'danger' : top >= 2 || score >= 30 ? 'caution' : 'safe';
  if (level === 'danger') score = Math.max(score, 65);
  if (level === 'caution') score = Math.min(Math.max(score, 30), 64);
  if (level === 'safe') score = Math.min(score, 29);
  return { score, level };
}

function excerpt(src: string, s: number, e: number, max = 160): string {
  const q = src.slice(s, e).replace(/\s+/g, ' ').trim();
  return q.length > max ? q.slice(0, max - 1) + '…' : q;
}

/** Scan a decoded payload (tag text, Base64…) and attribute hits to its span. */
function scanPayload(p: Payload): Hit[] {
  const view = buildView(p.text);
  const hits: Hit[] = runRules(view).map((h) => {
    const o = toOriginal(view, h.s, h.e);
    return {
      id: h.id,
      cat: h.cat,
      sev: h.sev,
      start: p.start,
      end: p.end,
      quote: excerpt(p.text, o.start, o.end),
      hidden: true,
      quoted: false,
      decoded: p.text,
    };
  });
  return hits.concat(linkHits(p.text, p.start, p.end - p.start, true, p.text));
}

export function scan(input: ScanInput | string): ScanResult {
  const inp: ScanInput = typeof input === 'string' ? { text: input } : input;
  const truncated = inp.text.length > MAX_CHARS;
  const text = truncated ? inp.text.slice(0, MAX_CHARS) : inp.text;
  const regions = (inp.regions ?? []).filter((r) => r.start < text.length && r.end > r.start).sort((a, b) => a.start - b.start);
  const quotes = (inp.quotes ?? []).filter((q) => q.start < text.length && q.end > q.start);

  const uni = analyzeUnicode(text);
  const homo = analyzeHomoglyphs(text);
  const encoded = findEncoded(text);

  // 1) instruction rules on the visible + hidden text
  const view = buildView(text);
  const fences = fencePositions(view.text);
  const hits: Hit[] = runRules(view).map((h) => {
    const o = toOriginal(view, h.s, h.e);
    const hiddenRegion = overlapping(regions, o.start, o.end);
    return {
      id: h.id,
      cat: h.cat,
      sev: h.sev,
      start: o.start,
      end: o.end,
      quote: excerpt(text, o.start, o.end),
      hidden: Boolean(hiddenRegion),
      quoted: inQuoteSpan(quotes, o.start, o.end) || quotedAt(view.text, h.s, h.e, fences),
    };
  });

  // 2) data-stealing links
  for (const h of linkHits(text, 0, null, false)) {
    h.hidden = Boolean(overlapping(regions, h.start, h.end));
    hits.push(h);
  }

  // 3) decoded payloads: smuggled Unicode and encoded blobs, scanned again
  const payloads: Payload[] = [...uni.payloads];
  const extra: Finding[] = [];
  for (const p of uni.payloads) hits.push(...scanPayload(p));
  for (const p of encoded) {
    const nested = scanPayload(p);
    const strong = nested.length > 0;
    if (!strong && (p.via === 'url' || p.via === 'entity')) continue;
    payloads.push(p);
    hits.push(...nested);
    extra.push({
      id: 'encoded.payload',
      category: 'encoded',
      severity: strong ? 'high' : 'low',
      spans: [{ start: p.start, end: p.end }],
      quote: excerpt(text, p.start, p.end, 60),
      decoded: p.text,
      hidden: true,
      count: 1,
      meta: { via: p.via },
    });
  }

  const findings: Finding[] = [...uni.findings, ...homo.findings, ...merge(hits)];

  // merge encoded payload findings into one
  if (extra.length) {
    const top = extra.reduce((a, b) => (rank(b.severity) > rank(a.severity) ? b : a));
    findings.push({
      ...top,
      spans: extra.flatMap((e) => e.spans).slice(0, 40),
      count: extra.length,
      decoded: extra.map((e) => e.decoded).join(' … '),
      meta: { via: [...new Set(extra.map((e) => String(e.meta?.via)))].join(', ') },
    });
  }

  // 4) text hidden by formatting (HTML / PDF analysis supplied the regions)
  const hiddenRegions = regions.filter((r) => !isChannel(r));
  const channelRegions = regions.filter(isChannel);
  const hiddenChars = hiddenRegions.reduce((n, r) => n + (r.end - r.start), 0);
  if (hiddenRegions.length) {
    const reasons = [...new Set(hiddenRegions.map((r) => r.reason))];
    findings.push({
      id: 'hidden.text',
      category: 'hidden',
      severity: hiddenChars >= 200 ? 'medium' : hiddenChars >= 15 ? 'low' : 'info',
      spans: hiddenRegions.slice(0, 60).map((r) => ({ start: r.start, end: r.end })),
      quote: excerpt(text, hiddenRegions[0].start, hiddenRegions[0].end, 120),
      hidden: true,
      count: hiddenRegions.length,
      meta: { chars: hiddenChars, reasons: reasons.join(',') },
    });
  }
  if (channelRegions.length) {
    const chars = channelRegions.reduce((n, r) => n + (r.end - r.start), 0);
    findings.push({
      id: 'hidden.channel',
      category: 'hidden',
      severity: chars >= 400 ? 'low' : 'info',
      spans: channelRegions.slice(0, 60).map((r) => ({ start: r.start, end: r.end })),
      quote: excerpt(text, channelRegions[0].start, channelRegions[0].end, 120),
      hidden: true,
      count: channelRegions.length,
      meta: { chars, reasons: [...new Set(channelRegions.map((r) => r.reason))].join(',') },
    });
  }

  findings.sort(
    (a, b) =>
      rank(b.severity) - rank(a.severity) ||
      Number(Boolean(b.hidden)) - Number(Boolean(a.hidden)) ||
      (a.spans[0]?.start ?? 0) - (b.spans[0]?.start ?? 0),
  );
  const { score, level } = scoreFindings(findings);

  return {
    score,
    level,
    findings,
    stats: {
      chars: text.length,
      invisible: uni.invisibleCount,
      hiddenChars,
      regions: regions.length,
      decoded: payloads.length,
      rules: RULE_COUNT + 12,
      truncated,
    },
    marks: [...uni.marks, ...homo.marks].sort((a, b) => a.start - b.start),
    payloads,
    regions,
  };
}

/** All evidence spans of the findings, for highlighting. */
export function evidenceSpans(findings: Finding[]): (Span & { severity: Severity; idx: number })[] {
  const out: (Span & { severity: Severity; idx: number })[] = [];
  findings.forEach((f, idx) => {
    if (f.category === 'invisible' || f.category === 'hidden' || f.category === 'smuggling' || f.category === 'bidi') return;
    for (const s of f.spans) out.push({ ...s, severity: f.severity, idx });
  });
  return out.sort((a, b) => a.start - b.start);
}
