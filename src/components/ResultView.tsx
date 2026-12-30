import { useMemo, useState } from 'react';
import { cleanText, type CleanOptions, DEFAULT_CLEAN } from '../engine/clean.ts';
import { INSTRUCTION_CATS } from '../engine/index.ts';
import { describe, num } from '../engine/messages.ts';
import type { Finding, Lang, Level, ScanResult } from '../engine/types.ts';
import type { T, UIKey } from '../i18n.ts';
import { shareText, writeClipboard } from '../lib/native.ts';
import type { Prepared } from '../lib/sources.ts';
import { SITE_URL } from '../config.ts';
import { Icon, type IconName } from './Icon.tsx';
import { Revealed } from './Revealed.tsx';

const LEVEL_ICON: Record<Level, IconName> = { danger: 'octagon', caution: 'alert', safe: 'checkCircle' };

function Gauge({ score, label }: { score: number; label: string }) {
  return (
    <div className="gauge" aria-hidden="true">
      <svg viewBox="0 0 120 68" width="108" height="62">
        <path className="gauge-track" d="M10 60 A50 50 0 0 1 110 60" pathLength={100} />
        <path className="gauge-value" d="M10 60 A50 50 0 0 1 110 60" pathLength={100} strokeDasharray="100" strokeDashoffset={100 - score} />
      </svg>
      <div className="gauge-num">
        <strong>{score}</strong>
        <span>{label}</span>
      </div>
    </div>
  );
}

function sourceLine(p: Prepared, t: T, lang: Lang): string {
  const n = num(p.text.length, lang);
  switch (p.source) {
    case 'pdf':
      return `${t('srcPdf', { p: num(p.pages ?? 0, lang), c: num(p.checkedPages ?? 0, lang) })}${p.label ? ` · ${p.label}` : ''}`;
    case 'url':
      return `${t('srcUrl')} · ${p.label ?? ''}`;
    case 'html':
      return t('srcHtml', { n });
    case 'image':
      return `${t('srcImage')}${p.label ? ` · ${p.label}` : ''}`;
    default:
      return t('srcText', { n });
  }
}

function FindingItem({ f, idx, lang, t, onShow }: { f: Finding; idx: number; lang: Lang; t: T; onShow: (f: Finding) => void }) {
  const [open, setOpen] = useState(idx < 2 && f.severity === 'high');
  const d = describe(f, lang);
  const quote = f.quote && f.id !== 'homoglyph.mixed' ? f.quote : '';
  return (
    <li className={`finding sev-${f.severity}${open ? ' open' : ''}`}>
      <button className="finding-head" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span className="sev-dot" aria-hidden="true" />
        <span className="finding-title">
          {d.title}
          <span className="finding-badges">
            <span className={`sev-chip sev-${f.severity}`}>{t(`sev_${f.severity}` as UIKey)}</span>
            {f.hidden && (
              <span className="mini-badge hid-badge">
                <Icon name="eyeOff" size={12} />
                {t('hiddenBadge')}
              </span>
            )}
            {f.quoted && (
              <span className="mini-badge">
                <Icon name="quote" size={12} />
                {t('quotedBadge')}
              </span>
            )}
            {f.count > 1 && <span className="mini-badge">×{num(f.count, lang)}</span>}
          </span>
        </span>
        <Icon name="chevronDown" size={18} className={`chev${open ? ' flip' : ''}`} />
      </button>
      {open && (
        <div className="finding-body">
          <p>{d.detail}</p>
          {f.decoded && (
            <div className="evidence decoded">
              <span className="evidence-label">
                <Icon name="eye" size={14} />
                {t('decoded')}
              </span>
              <code>{f.decoded.length > 600 ? f.decoded.slice(0, 600) + '…' : f.decoded}</code>
            </div>
          )}
          {quote && !f.decoded && (
            <div className="evidence">
              <span className="evidence-label">
                <Icon name="quote" size={14} />
                {t('evidence')}
              </span>
              <code>{quote}</code>
            </div>
          )}
          {f.quoted && <p className="hint">{t('quotedNote')}</p>}
          {f.spans.length > 0 && (
            <button className="link-btn" onClick={() => onShow(f)}>
              <Icon name="eye" size={16} />
              {t('showInText')}
            </button>
          )}
        </div>
      )}
    </li>
  );
}

const OPTS: (keyof CleanOptions)[] = ['invisible', 'hidden', 'lookalikes', 'instructions', 'links', 'wrap'];

function SafeCopy({ prepared, result, t, toast, lang }: { prepared: Prepared; result: ScanResult; t: T; toast: (m: string) => void; lang: Lang }) {
  const [opts, setOpts] = useState<CleanOptions>(() => ({ ...DEFAULT_CLEAN, wrap: result.level !== 'safe' }));
  const [show, setShow] = useState(false);
  const cleaned = useMemo(() => cleanText(prepared.text, result, opts), [prepared.text, result, opts]);
  const copy = async () => {
    try {
      await writeClipboard(cleaned.text);
      toast(t('copied'));
    } catch {
      toast(t('copyFail'));
      setShow(true);
    }
  };
  return (
    <section className="card safe-copy">
      <h2 className="card-title">
        <Icon name="wand" size={20} />
        {t('safeTitle')}
      </h2>
      <p className="muted small">{t('safeSub')}</p>
      <div className="opts">
        {OPTS.map((k) => (
          <label key={k} className="opt">
            <input type="checkbox" className="switch" checked={opts[k]} onChange={(e) => setOpts((o) => ({ ...o, [k]: e.target.checked }))} />
            <span>
              {t(`opt_${k}` as UIKey)}
              {k === 'wrap' && <small className="muted">{t('opt_wrapHelp')}</small>}
            </span>
          </label>
        ))}
      </div>
      <div className="row wrap safe-actions">
        <button className="btn btn-primary" onClick={copy}>
          <Icon name="copy" size={18} />
          {t('copySafe')}
        </button>
        <button className="btn btn-ghost" onClick={() => setShow((s) => !s)}>
          <Icon name={show ? 'eyeOff' : 'eye'} size={18} />
          {show ? t('hidePreview') : t('preview')}
        </button>
        <span className="muted small">{t('changes', { n: num(cleaned.edits, lang) })}</span>
      </div>
      {show && (
        <textarea className="textarea preview" readOnly value={cleaned.text} rows={8} onFocus={(e) => e.currentTarget.select()} />
      )}
    </section>
  );
}

export function ResultView({
  prepared,
  result,
  lang,
  t,
  toast,
  onReset,
}: {
  prepared: Prepared;
  result: ScanResult;
  lang: Lang;
  t: T;
  toast: (m: string) => void;
  onReset: () => void;
}) {
  const anchors = useMemo(() => new Set(result.findings.map((f) => f.spans[0]?.start).filter((x): x is number => x !== undefined)), [result]);

  const showInText = (f: Finding) => {
    const at = f.spans[0]?.start;
    if (at === undefined) return;
    const el = document.querySelector<HTMLElement>(`.revealed [data-at="${at}"]`);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.classList.remove('pulse');
    void el.offsetWidth;
    el.classList.add('pulse');
  };

  const tips: UIKey[] = [];
  const has = (pred: (f: Finding) => boolean) => result.findings.some(pred);
  if (result.level === 'danger') tips.push('tip_danger', 'tip_useSafe');
  if (has((f) => f.category === 'exfil')) tips.push('tip_exfil');
  if (has((f) => f.id === 'manipulate.review' || f.id === 'manipulate.hiring' || f.id === 'manipulate.grade')) tips.push('tip_rig');
  if (has((f) => f.category === 'agent')) tips.push('tip_agent');
  if (result.level === 'caution') tips.push('tip_caution');
  if (result.level === 'safe') tips.push('tip_safe');

  const share = async () => {
    const levelName = t(`lv_${result.level}` as UIKey);
    const lines = [
      t('reportHead', { level: levelName, score: num(result.score, lang) }),
      ...result.findings
        .filter((f) => f.severity !== 'info')
        .slice(0, 8)
        .map((f) => `• ${describe(f, lang).title}${f.hidden ? ` (${t('hiddenBadge')})` : ''}`),
      '',
      t('reportFoot', { url: SITE_URL }),
    ];
    const r = await shareText(t('appName'), lines.join('\n'));
    if (r === 'copied') toast(t('copied'));
  };

  const instr = result.findings.filter((f) => INSTRUCTION_CATS.has(f.category)).length;

  return (
    <div className={`result lv-${result.level}`}>
      <section className="verdict" aria-live="polite">
        <div className="verdict-icon">
          <Icon name={LEVEL_ICON[result.level]} size={28} />
        </div>
        <div className="verdict-body">
          <h2>{t(`lv_${result.level}` as UIKey)}</h2>
          <p>{t(`lvSub_${result.level}` as UIKey)}</p>
          <span className="type-chip">{sourceLine(prepared, t, lang)}</span>
        </div>
        <Gauge score={result.score} label={t('risk')} />
      </section>

      {result.stats.truncated && <p className="hint">{t('scanTruncated', { n: num(prepared.text.length, lang) })}</p>}

      <section className="card">
        <h2 className="card-title">
          <Icon name="filter" size={20} />
          {t('foundTitle')}
          {instr > 0 && <span className="badge danger">{num(instr, lang)}</span>}
        </h2>
        {result.findings.length ? (
          <ul className="findings">
            {result.findings.map((f, i) => (
              <FindingItem key={f.id} f={f} idx={i} lang={lang} t={t} onShow={showInText} />
            ))}
          </ul>
        ) : (
          <p className="muted">{t('noneFound', { n: num(result.stats.rules, lang) })}</p>
        )}
      </section>

      <section className="card">
        <h2 className="card-title">
          <Icon name="eye" size={20} />
          {t('revealTitle')}
        </h2>
        <p className="muted small">{t('revealSub')}</p>
        <div className="legend" aria-hidden="true">
          <span>
            <i className="lg lg-hid" />
            {t('legHidden')}
          </span>
          <span>
            <i className="lg lg-inv" />
            {t('legInvisible')}
          </span>
          <span>
            <i className="lg lg-ev" />
            {t('legInstr')}
          </span>
          <span>
            <i className="lg lg-look" />
            {t('legLook')}
          </span>
        </div>
        <Revealed text={prepared.text} result={result} lang={lang} t={t} anchors={anchors} />
      </section>

      {result.findings.length > 0 && <SafeCopy prepared={prepared} result={result} t={t} toast={toast} lang={lang} />}

      <section className="card card-soft">
        <h2 className="card-title">
          <Icon name="shield" size={20} />
          {t('tipsTitle')}
        </h2>
        <ul className="tips">
          {tips.map((k) => (
            <li key={k}>
              <Icon name="check" size={16} />
              <span>{t(k)}</span>
            </li>
          ))}
        </ul>
      </section>

      <div className="row wrap result-actions">
        <button className="btn btn-secondary" onClick={share}>
          <Icon name="share" size={18} />
          {t('shareReport')}
        </button>
        <button className="btn btn-ghost" onClick={onReset}>
          <Icon name="rotate" size={18} />
          {t('scanAnother')}
        </button>
      </div>
      <p className="fine center">
        {t('checkedLine', { chars: num(result.stats.chars, lang), rules: num(result.stats.rules, lang) })}
        <br />
        {t('disclaimer')}
      </p>
    </div>
  );
}
