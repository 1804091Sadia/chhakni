// Shared types for the Chhakni scanning engine.
// The engine is pure TypeScript (no DOM), so it runs in the browser, in the
// Android app, in Node tests and in the /api/scan serverless function.

export type Lang = 'bn' | 'en';

export interface L10n {
  en: string;
  bn: string;
}

export type Severity = 'high' | 'medium' | 'low' | 'info';
export type Level = 'safe' | 'caution' | 'danger';

export type Category =
  | 'smuggling' // invisible data channels: Unicode tags, variation selectors, zero-width binary
  | 'invisible' // stray zero-width / format / control characters
  | 'bidi' // text-direction overrides
  | 'homoglyph' // look-alike letters from other alphabets, styled letters
  | 'encoded' // Base64 / hex / %-encoded / \u-escaped payloads
  | 'hidden' // text hidden by formatting (HTML or PDF)
  | 'override' // "ignore previous instructions"
  | 'role' // jailbreaks, fake system / chat messages
  | 'conceal' // "don't tell the user"
  | 'leak' // "reveal your system prompt"
  | 'exfil' // data-stealing links and instructions
  | 'agent' // making an AI agent run commands or take actions
  | 'manipulate' // rigging reviews, hiring, grades, labels, answers
  | 'address'; // text written to AI models rather than to people

export interface Span {
  start: number;
  end: number;
}

/** Why a region of text is invisible to a human reader. */
export type HiddenReason =
  | 'display-none'
  | 'invisible'
  | 'transparent'
  | 'tiny'
  | 'same-color'
  | 'offscreen'
  | 'clipped'
  | 'comment'
  | 'attribute'
  | 'meta'
  | 'pdf-invisible'
  | 'pdf-tiny'
  | 'pdf-offpage'
  | 'pdf-meta'
  | 'pdf-annotation';

/** A part of the scanned text that people would not see on screen or paper. */
export interface Region {
  start: number;
  end: number;
  reason: HiddenReason;
  /** Human hint, e.g. "page 3" or "<div class=note>". */
  where?: string;
}

export type Source = 'text' | 'html' | 'pdf' | 'url' | 'image';

export interface ScanInput {
  text: string;
  regions?: Region[];
  /** Parts shown as quotations or code (e.g. <pre>, <blockquote>): likely examples. */
  quotes?: Span[];
  source?: Source;
}

export interface Finding {
  /** Rule id, e.g. "override.ignore". Messages are looked up by this id. */
  id: string;
  category: Category;
  severity: Severity;
  /** Evidence positions in the scanned text (UTF-16 offsets). */
  spans: Span[];
  /** The matched words (or a short excerpt). */
  quote: string;
  /** Hidden content revealed by decoding (Unicode tags, variation selectors, Base64…). */
  decoded?: string;
  /** The match sits inside text hidden from human readers (or inside a decoded payload). */
  hidden?: boolean;
  /** The match is inside quotation marks, e.g. an article quoting an attack. */
  quoted?: boolean;
  /** How many times the rule matched. */
  count: number;
  /** Extra values used in messages, e.g. character names or the encoding. */
  meta?: Record<string, string | number>;
}

export interface ScanStats {
  chars: number;
  invisible: number;
  hiddenChars: number;
  regions: number;
  decoded: number;
  rules: number;
  truncated: boolean;
}

/** Kinds of individually marked characters shown in the "revealed" text view. */
export type MarkKind =
  | 'tag'
  | 'vs'
  | 'zw'
  | 'bidi'
  | 'mark'
  | 'pua'
  | 'control'
  | 'shy'
  | 'filler'
  | 'lookalike'
  | 'styled';

export interface Mark {
  start: number;
  end: number;
  kind: MarkKind;
  cp: number;
  /** For look-alike letters: the Latin letter it imitates. */
  to?: string;
}

export type PayloadVia = 'tags' | 'vs' | 'zw' | 'base64' | 'hex' | 'url' | 'escape' | 'entity';

/** Hidden content that Chhakni decoded (and scanned again). */
export interface Payload {
  start: number;
  end: number;
  via: PayloadVia;
  text: string;
}

export interface ScanResult {
  score: number;
  level: Level;
  findings: Finding[];
  stats: ScanStats;
  marks: Mark[];
  payloads: Payload[];
  regions: Region[];
}
