// Vercel serverless function: fetch a public web page (or PDF) so the app can
// scan it in the browser. Browsers cannot read other sites directly (CORS),
// so this proxy fetches the page and returns its raw HTML + stylesheets.
//
//   POST /api/fetch  { url }  ->  { url, kind: 'html'|'text'|'pdf', body, css[], truncated }
//
// Nothing is stored or logged. Abuse protection:
//  * http/https on ports 80/443 only, no credentials in the URL
//  * every DNS answer is checked at connection time; private, loopback,
//    link-local, CGNAT, multicast and reserved addresses are refused
//    (blocks SSRF, including DNS-rebinding and redirect tricks)
//  * at most 4 redirects, 9 s per request, size caps, HTML/text/PDF only
//  * CORS only for the app's own origins

import dns from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import zlib from 'node:zlib';

interface Req {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
  socket?: { remoteAddress?: string };
}

interface Res {
  status(code: number): Res;
  setHeader(name: string, value: string): void;
  json(body: unknown): void;
  end(): void;
}

const UA = 'Mozilla/5.0 (compatible; ChhakniBot/1.0; +https://chhakni.vercel.app)';
const MAX_HTML = 2_500_000;
const MAX_PDF = 3_000_000;
const MAX_CSS = 400_000;
const MAX_SHEETS = 6;
const ORIGINS = [/^https:\/\/chhakni\.vercel\.app$/, /^https:\/\/chhakni-[\w-]+\.vercel\.app$/, /^https?:\/\/localhost(:\d+)?$/, /^capacitor:\/\/localhost$/];

class Refused extends Error {}

function privateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return (
      a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && (b === 168 || b === 0)) ||
      (a === 198 && (b === 18 || b === 19))
    );
  }
  if (net.isIPv6(ip)) {
    const x = ip.toLowerCase();
    if (x === '::' || x === '::1') return true;
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(x);
    if (mapped) return privateIp(mapped[1]);
    return /^(fc|fd|fe[89ab]|ff|64:ff9b:|2001:db8|2002:)/.test(x);
  }
  return true;
}

type LookupCb = (err: NodeJS.ErrnoException | null, address: string | dns.LookupAddress[], family?: number) => void;

function guardedLookup(hostname: string, options: dns.LookupOptions, cb: LookupCb): void {
  dns.lookup(hostname, { ...options, all: true }, (err, addrs) => {
    if (err) return cb(err, '');
    const list = addrs as dns.LookupAddress[];
    if (!list.length || list.some((a) => privateIp(a.address))) return cb(new Refused('blocked_address') as NodeJS.ErrnoException, '');
    if (options.all) cb(null, list);
    else cb(null, list[0].address, list[0].family);
  });
}

function checkUrl(raw: string, base?: URL): URL {
  let u: URL;
  try {
    u = new URL(raw, base);
  } catch {
    throw new Refused('bad_url');
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Refused('bad_url');
  if (u.username || u.password) throw new Refused('bad_url');
  if (u.port && u.port !== '80' && u.port !== '443') throw new Refused('blocked_port');
  const host = u.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!host || host === 'localhost' || /\.(local|localhost|internal|home|lan|corp|intranet)$/.test(host)) throw new Refused('blocked_address');
  if (net.isIP(host) && privateIp(host)) throw new Refused('blocked_address');
  return u;
}

interface Got {
  status: number;
  type: string;
  body: Buffer;
  url: URL;
  truncated: boolean;
}

function once(u: URL, accept: string, max: number): Promise<Got | { redirect: string }> {
  return new Promise((resolve, reject) => {
    const mod = u.protocol === 'https:' ? https : http;
    const req = mod.get(
      u,
      {
        lookup: guardedLookup as unknown as typeof dns.lookup,
        timeout: 9000,
        headers: { 'user-agent': UA, accept, 'accept-language': 'en,bn;q=0.8', 'accept-encoding': 'gzip, deflate, br' },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          resolve({ redirect: res.headers.location });
          return;
        }
        const enc = String(res.headers['content-encoding'] ?? '').toLowerCase();
        const stream =
          enc === 'gzip' ? res.pipe(zlib.createGunzip()) : enc === 'deflate' ? res.pipe(zlib.createInflate()) : enc === 'br' ? res.pipe(zlib.createBrotliDecompress()) : res;
        const chunks: Buffer[] = [];
        let size = 0;
        let truncated = false;
        stream.on('data', (c: Buffer) => {
          if (truncated) return;
          size += c.length;
          if (size > max) {
            truncated = true;
            chunks.push(c.subarray(0, c.length - (size - max)));
            req.destroy();
            resolve({ status, type: String(res.headers['content-type'] ?? ''), body: Buffer.concat(chunks), url: u, truncated });
            return;
          }
          chunks.push(c);
        });
        stream.on('end', () => resolve({ status, type: String(res.headers['content-type'] ?? ''), body: Buffer.concat(chunks), url: u, truncated }));
        stream.on('error', (e) => (truncated ? undefined : reject(e)));
      },
    );
    req.on('timeout', () => req.destroy(new Refused('timeout')));
    req.on('error', reject);
  });
}

async function get(start: URL, accept: string, max: number): Promise<Got> {
  let u = start;
  for (let hop = 0; hop <= 4; hop++) {
    const r = await once(u, accept, max);
    if ('redirect' in r) {
      u = checkUrl(r.redirect, u);
      continue;
    }
    return r;
  }
  throw new Refused('too_many_redirects');
}

function decode(buf: Buffer, type: string): string {
  const head = buf.subarray(0, 2048).toString('latin1');
  const cs = /charset=["']?([\w-]+)/i.exec(type)?.[1] ?? /<meta[^>]+charset=["']?([\w-]+)/i.exec(head)?.[1] ?? 'utf-8';
  try {
    return new TextDecoder(cs.toLowerCase()).decode(buf);
  } catch {
    return new TextDecoder('utf-8').decode(buf);
  }
}

function stylesheets(html: string, base: URL): URL[] {
  const out: URL[] = [];
  for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
    const tag = m[0];
    if (!/rel\s*=\s*["']?[^"'>]*stylesheet/i.test(tag) || /media\s*=\s*["']?print/i.test(tag)) continue;
    const href = /href\s*=\s*["']([^"']+)["']|href\s*=\s*([^\s>]+)/i.exec(tag);
    const raw = href?.[1] ?? href?.[2];
    if (!raw) continue;
    try {
      out.push(checkUrl(raw, base));
    } catch {
      /* skip */
    }
    if (out.length >= MAX_SHEETS) break;
  }
  return out;
}

const hits = new Map<string, number[]>();
function limited(ip: string): boolean {
  const now = Date.now();
  const list = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 5000) hits.clear();
  return list.length > 20;
}

export default async function handler(req: Req, res: Res) {
  const origin = String(req.headers.origin ?? '');
  if (ORIGINS.some((r) => r.test(origin))) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'content-type');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });

  const ip = String(req.headers['x-forwarded-for'] ?? req.socket?.remoteAddress ?? '').split(',')[0].trim();
  if (limited(ip)) return res.status(429).json({ error: 'rate_limited' });

  let body = req.body as { url?: unknown } | string | undefined;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body) as { url?: unknown };
    } catch {
      body = {};
    }
  }
  const raw = typeof body?.url === 'string' ? body.url.trim() : '';
  if (!raw || raw.length > 2048) return res.status(400).json({ error: 'bad_url' });

  try {
    const target = checkUrl(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    const page = await get(target, 'text/html,application/xhtml+xml,application/pdf;q=0.9,text/plain;q=0.8,*/*;q=0.1', MAX_PDF);
    if (page.status >= 400) return res.status(502).json({ error: `upstream_${page.status}` });
    const type = page.type.toLowerCase();
    const isPdf = type.includes('application/pdf') || page.body.subarray(0, 5).toString('latin1') === '%PDF-';
    if (isPdf) {
      if (page.truncated) return res.status(413).json({ error: 'pdf_too_large' });
      return res.status(200).json({ url: page.url.href, kind: 'pdf', body: page.body.toString('base64'), css: [], truncated: false });
    }
    if (!/html|xml|text\/plain/.test(type) && type) return res.status(415).json({ error: 'unsupported_type' });
    const text = decode(page.body.subarray(0, MAX_HTML), page.type);
    if (type.includes('text/plain')) return res.status(200).json({ url: page.url.href, kind: 'text', body: text, css: [], truncated: page.truncated });

    const css: string[] = [];
    let total = 0;
    await Promise.all(
      stylesheets(text, page.url).map(async (u) => {
        try {
          const s = await get(u, 'text/css,*/*;q=0.1', MAX_CSS);
          if (s.status < 400 && total < MAX_CSS * 2) {
            const t = decode(s.body, s.type);
            total += t.length;
            css.push(t);
          }
        } catch {
          /* a missing stylesheet is fine */
        }
      }),
    );
    return res.status(200).json({ url: page.url.href, kind: 'html', body: text, css, truncated: page.truncated || page.body.length > MAX_HTML });
  } catch (e) {
    const code = e instanceof Refused ? e.message : (e as { code?: string })?.code === 'ENOTFOUND' ? 'not_found' : 'fetch_failed';
    return res.status(e instanceof Refused ? 400 : 502).json({ error: code });
  }
}
