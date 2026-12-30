// Finds encoded blobs (Base64, hex, %-encoding, \u / \x escapes, HTML
// entities), decodes them, and returns the ones that turn into real text so
// they can be scanned again. Random IDs and hashes decode to noise and are
// ignored.

import { readable } from './unicode.ts';
import type { Payload } from './types.ts';

const B64 = /(?<![A-Za-z0-9+/=_-])(?:[A-Za-z0-9+/]{4}){5,}(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?(?![A-Za-z0-9+/=_-])/g;
const B64URL = /(?<![A-Za-z0-9+/=_-])[A-Za-z0-9_-]{24,}(?![A-Za-z0-9+/=_-])/g;
const HEX = /(?<![0-9a-fA-F])(?:[0-9a-fA-F]{2}){12,}(?![0-9a-fA-F])/g;
const HEX_ESC = /(?:\\x[0-9a-fA-F]{2}){6,}/g;
const U_ESC = /(?:\\u[0-9a-fA-F]{4}){4,}/g;
const PCT = /[A-Za-z0-9._~+-]*(?:%[0-9a-fA-F]{2}[A-Za-z0-9._~+-]*){4,}/g;
const ENT = /(?:&#(?:x[0-9a-fA-F]{1,6}|\d{1,7});){4,}/g;

const utf8 = (bytes: Uint8Array): string | null => {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
};

function fromB64(s: string): string | null {
  try {
    const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '='));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return utf8(bytes);
  } catch {
    return null;
  }
}

function fromHex(s: string): string | null {
  const bytes = new Uint8Array(s.length / 2);
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(s.slice(i * 2, i * 2 + 2), 16);
  return utf8(bytes);
}

/** Text worth showing: readable, several letters, and not just one long word. */
function meaningful(s: string): boolean {
  const t = s.trim();
  return t.length >= 6 && readable(t, 6) && /\s/.test(t);
}

export function findEncoded(text: string, limit = 40): Payload[] {
  const out: Payload[] = [];
  const taken: [number, number][] = [];
  const free = (a: number, b: number) => !taken.some(([x, y]) => a < y && b > x);
  const add = (start: number, end: number, via: Payload['via'], decoded: string | null) => {
    if (out.length >= limit || decoded === null || !free(start, end)) return;
    if (!meaningful(decoded)) return;
    taken.push([start, end]);
    out.push({ start, end, via, text: decoded.trim() });
  };

  for (const m of text.matchAll(B64)) {
    const s = m[0];
    // Long plain words or hex hashes are also valid Base64; meaningful() filters their noise.
    add(m.index!, m.index! + s.length, 'base64', fromB64(s));
  }
  for (const m of text.matchAll(B64URL)) {
    if (!/[-_]/.test(m[0])) continue;
    add(m.index!, m.index! + m[0].length, 'base64', fromB64(m[0]));
  }
  for (const m of text.matchAll(HEX)) add(m.index!, m.index! + m[0].length, 'hex', fromHex(m[0]));
  for (const m of text.matchAll(HEX_ESC)) add(m.index!, m.index! + m[0].length, 'hex', fromHex(m[0].replace(/\\x/g, '')));
  for (const m of text.matchAll(U_ESC)) {
    const decoded = m[0].replace(/\\u([0-9a-fA-F]{4})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16)));
    add(m.index!, m.index! + m[0].length, 'escape', decoded);
  }
  for (const m of text.matchAll(ENT)) {
    const decoded = m[0].replace(/&#(x[0-9a-fA-F]+|\d+);/g, (_, n: string) => {
      const cp = n[0] === 'x' ? parseInt(n.slice(1), 16) : parseInt(n, 10);
      return cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    });
    add(m.index!, m.index! + m[0].length, 'entity', decoded);
  }
  for (const m of text.matchAll(PCT)) {
    let decoded: string | null = null;
    try {
      decoded = decodeURIComponent(m[0].replace(/\+/g, ' '));
    } catch {
      decoded = null;
    }
    if (decoded && decoded !== m[0]) add(m.index!, m.index! + m[0].length, 'url', decoded);
  }
  return out.sort((a, b) => a.start - b.start);
}
