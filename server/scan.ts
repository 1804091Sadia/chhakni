// Free public API: scan text for hidden prompt-injection tricks.
// Source for api/scan.js (bundled with `npm run build:api`, so the
// serverless function has no TypeScript or path-resolution surprises).
//
//   GET  /api/scan                      -> usage
//   POST /api/scan { text, lang?, clean? } -> { level, score, findings[], stats, clean? }
//
// The text is processed in memory and never stored or logged.

import { cleanText, DEFAULT_CLEAN } from '../src/engine/clean.ts';
import { scan } from '../src/engine/index.ts';
import { describe } from '../src/engine/messages.ts';
import type { Lang } from '../src/engine/types.ts';

interface Req {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface Res {
  status(code: number): Res;
  setHeader(name: string, value: string): void;
  json(body: unknown): void;
  end(): void;
}

const MAX = 200_000;
const VERSION = '1.0.0';

export default function handler(req: Req, res: Res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'content-type');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method === 'GET') {
    return res.status(200).json({
      name: 'Chhakni scan API',
      version: VERSION,
      usage: 'POST JSON {"text": "...", "lang": "en"|"bn", "clean": true} to this URL.',
      limits: { maxChars: MAX },
      docs: 'https://chhakni.vercel.app/?tab=api',
    });
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });

  let body = req.body as { text?: unknown; lang?: unknown; clean?: unknown } | string | undefined;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body) as { text?: unknown };
    } catch {
      return res.status(400).json({ error: 'invalid_json' });
    }
  }
  const text = typeof body?.text === 'string' ? body.text : '';
  if (!text.trim()) return res.status(400).json({ error: 'missing_text' });
  if (text.length > MAX) return res.status(413).json({ error: 'too_long', maxChars: MAX });
  const lang: Lang = body?.lang === 'bn' ? 'bn' : 'en';

  const r = scan({ text, source: 'text' });
  const findings = r.findings.map((f) => {
    const d = describe(f, lang);
    return {
      id: f.id,
      category: f.category,
      severity: f.severity,
      title: d.title,
      detail: d.detail,
      quote: f.quote || undefined,
      decoded: f.decoded,
      hidden: f.hidden || undefined,
      quoted: f.quoted || undefined,
      count: f.count,
      spans: f.spans.slice(0, 20),
    };
  });
  return res.status(200).json({
    version: VERSION,
    level: r.level,
    score: r.score,
    findings,
    stats: r.stats,
    clean: body?.clean ? cleanText(text, r, DEFAULT_CLEAN).text : undefined,
  });
}
