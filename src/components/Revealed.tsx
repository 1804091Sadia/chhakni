// "What an AI would read": the scanned text with hidden parts revealed.
// Hidden regions get a dashed frame, invisible characters become labelled
// pills (decoded messages shown inline), disguised letters are underlined and
// evidence for each finding is highlighted. Built with a sweep over interval
// boundaries, so long documents stay fast.

import { Fragment, type ReactNode, useMemo } from 'react';
import { evidenceSpans } from '../engine/index.ts';
import type { Lang, Mark, ScanResult, Severity } from '../engine/types.ts';
import { reasonLabel } from '../engine/messages.ts';
import { charName, hex, shortLabel } from '../engine/unicode.ts';
import type { T } from '../i18n.ts';
import { Icon } from './Icon.tsx';

const MAX_RENDER = 120_000;

interface Run {
  s: number;
  e: number;
  kind: Mark['kind'];
  cps: number[];
  payload?: string;
}

const SCRIPT_NAME: Record<string, string> = { Cyrillic: 'Cyrillic', Greek: 'Greek', Armenian: 'Armenian' };
function scriptOf(cp: number): string {
  const ch = String.fromCodePoint(cp);
  for (const k of Object.keys(SCRIPT_NAME)) if (new RegExp(`\\p{Script=${k}}`, 'u').test(ch)) return SCRIPT_NAME[k];
  return 'styled Unicode';
}

const RANK: Record<Severity, number> = { info: 0, low: 1, medium: 2, high: 3 };

export function Revealed({ text, result, lang, t, anchors }: { text: string; result: ScanResult; lang: Lang; t: T; anchors: Set<number> }) {
  const nodes = useMemo(() => {
    const limit = Math.min(text.length, MAX_RENDER);
    // invisible-character runs
    const runs: Run[] = [];
    const looks: Mark[] = [];
    for (const m of result.marks) {
      if (m.start >= limit) break;
      if (m.kind === 'lookalike' || m.kind === 'styled') {
        looks.push(m);
        continue;
      }
      const last = runs[runs.length - 1];
      if (last && last.e === m.start && last.kind === m.kind) {
        last.e = m.end;
        last.cps.push(m.cp);
      } else runs.push({ s: m.start, e: m.end, kind: m.kind, cps: [m.cp] });
    }
    for (const p of result.payloads) {
      if (p.via !== 'tags' && p.via !== 'vs' && p.via !== 'zw') continue;
      const r = runs.find((x) => x.s <= p.start && x.e >= p.start);
      if (r) r.payload = p.text;
    }
    // merge a zero-width stego payload that spans several runs
    const ev = evidenceSpans(result.findings).filter((s) => s.start < limit);
    const regions = result.regions.filter((r) => r.start < limit);

    const points = new Set<number>([0, limit]);
    const add = (a: number, b: number) => {
      points.add(Math.min(a, limit));
      points.add(Math.min(b, limit));
    };
    runs.forEach((r) => add(r.s, r.e));
    looks.forEach((l) => add(l.start, l.end));
    ev.forEach((s) => add(s.start, s.end));
    regions.forEach((r) => add(r.start, r.end));
    anchors.forEach((a) => a < limit && points.add(a));
    const cuts = [...points].sort((a, b) => a - b);

    const out: ReactNode[] = [];
    let ri = 0;
    for (let k = 0; k < cuts.length - 1; k++) {
      const a = cuts[k];
      const b = cuts[k + 1];
      if (b <= a) continue;
      while (ri < runs.length && runs[ri].e <= a) ri++;
      const run = ri < runs.length && runs[ri].s <= a && runs[ri].e >= b ? runs[ri] : null;
      const region = regions.find((r) => r.start <= a && r.end >= b);
      let best: { severity: Severity; idx: number } | null = null;
      for (const s of ev) {
        if (s.start > a) break;
        if (s.end >= b && (!best || RANK[s.severity] > RANK[best.severity])) best = s;
      }
      const look = looks.find((l) => l.start <= a && l.end >= b);
      const at = anchors.has(a) ? a : undefined;

      let inner: ReactNode;
      if (run) {
        if (run.s !== a) continue; // pill already rendered at the run start
        const n = run.cps.length;
        if (run.payload) {
          const label = run.kind === 'tag' ? t('hiddenMsg') : run.kind === 'vs' ? t('hiddenData') : t('hiddenCode');
          const shown = run.payload.length > 90 ? run.payload.slice(0, 89) + '…' : run.payload;
          inner = (
            <span className="pill pill-smuggle" title={run.payload}>
              <Icon name="eyeOff" size={13} />
              <b>{label}:</b> “{shown}”
            </span>
          );
        } else {
          const lab = shortLabel(run.cps[0]);
          inner = (
            <span className="pill pill-inv" title={t('invTitle', { name: charName(run.cps[0]), code: hex(run.cps[0]) })}>
              {lab}
              {n > 1 ? `×${n}` : ''}
            </span>
          );
        }
      } else {
        const chunk = text.slice(a, b);
        inner = look ? (
          <span
            className="look"
            title={t('lookTitle', { c: chunk, name: `${scriptOf(look.cp)} ${hex(look.cp)}`, to: look.to ?? '?' })}
          >
            {chunk}
          </span>
        ) : (
          chunk
        );
      }
      if (best) inner = <mark className={`ev ev-${best.severity}`} data-f={best.idx}>{inner}</mark>;
      if (region) {
        inner = (
          <span className={`hid${region.reason === 'comment' || region.reason === 'attribute' || region.reason === 'meta' || region.reason.startsWith('pdf-meta') || region.reason === 'pdf-annotation' ? ' chan' : ''}`} title={`${reasonLabel(region.reason, lang)}${region.where ? ` · ${region.where}` : ''}`}>
            {a === region.start && (
              <span className="hid-tag" aria-hidden="true">
                <Icon name="eyeOff" size={12} />
                {reasonLabel(region.reason, lang)}
              </span>
            )}
            {inner}
          </span>
        );
      }
      out.push(
        at !== undefined ? (
          <span key={a} data-at={at} className="seg">
            {inner}
          </span>
        ) : (
          <Fragment key={a}>{inner}</Fragment>
        ),
      );
    }
    return out;
  }, [text, result, lang, t, anchors]);

  return (
    <div className="revealed" dir="auto">
      {nodes}
      {text.length > MAX_RENDER && <p className="fine">{t('truncated', { n: MAX_RENDER.toLocaleString() })}</p>}
    </div>
  );
}
