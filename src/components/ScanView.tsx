import { type ClipboardEvent, type DragEvent, useEffect, useRef, useState } from 'react';
import { SAMPLES } from '../data/samples.ts';
import type { Lang, ScanResult } from '../engine/types.ts';
import type { T, UIKey } from '../i18n.ts';
import { isNative, readClipboard } from '../lib/native.ts';
import type { Prepared } from '../lib/sources.ts';
import { Icon } from './Icon.tsx';
import { ResultView } from './ResultView.tsx';

export type Mode = 'text' | 'file' | 'url';

export interface Busy {
  stage: 'reading' | 'rendering' | 'ocr' | 'fetching' | 'scanning';
  done?: number;
  total?: number;
}

export interface ScanViewProps {
  t: T;
  lang: Lang;
  mode: Mode;
  setMode: (m: Mode) => void;
  text: string;
  setText: (s: string) => void;
  rich: string | null;
  setRich: (h: string | null) => void;
  url: string;
  setUrl: (s: string) => void;
  busy: Busy | null;
  error: string | null;
  prepared: Prepared | null;
  result: ScanResult | null;
  onScanText: () => void;
  onScanUrl: () => void;
  onFile: (f: File) => void;
  onSample: (id: string) => void;
  onReset: () => void;
  toast: (m: string) => void;
}

async function readRichClipboard(): Promise<{ text: string; html: string | null }> {
  if (!isNative && navigator.clipboard && 'read' in navigator.clipboard) {
    try {
      const items = await navigator.clipboard.read();
      for (const it of items) {
        const html = it.types.includes('text/html') ? await (await it.getType('text/html')).text() : null;
        const text = it.types.includes('text/plain') ? await (await it.getType('text/plain')).text() : '';
        if (text || html) return { text, html };
      }
    } catch {
      /* permission denied or unsupported: fall back to plain text */
    }
  }
  return { text: await readClipboard(), html: null };
}

function stageText(b: Busy, t: T): string {
  switch (b.stage) {
    case 'reading':
      return t('stageReading');
    case 'rendering':
      return t('stageRendering', { d: (b.done ?? 0) + 1, t: b.total ?? 1 });
    case 'ocr':
      return t('stageOcr', { d: b.done ?? 0 });
    case 'fetching':
      return t('stageFetching');
    default:
      return t('scanning');
  }
}

export function ScanView(p: ScanViewProps) {
  const { t, lang, mode, setMode } = p;
  const fileRef = useRef<HTMLInputElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState(false);

  useEffect(() => {
    if (p.result) resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [p.result]);

  const onPaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const html = e.clipboardData.getData('text/html');
    const plain = e.clipboardData.getData('text/plain');
    // Keep the rich version only when the whole box is being replaced by this paste.
    if (html && plain && (!p.text.trim() || e.currentTarget.selectionStart === 0 && e.currentTarget.selectionEnd === p.text.length)) {
      e.preventDefault();
      p.setText(plain);
      p.setRich(html);
    } else if (p.rich) p.setRich(null);
  };

  const paste = async () => {
    try {
      const { text, html } = await readRichClipboard();
      if (!text && !html) {
        p.toast(t('errEmpty'));
        return;
      }
      p.setText(text);
      p.setRich(html);
    } catch {
      p.toast(t('errEmpty'));
    }
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDrag(false);
    const f = e.dataTransfer.files?.[0];
    if (f) {
      setMode('file');
      p.onFile(f);
      return;
    }
    const html = e.dataTransfer.getData('text/html');
    const plain = e.dataTransfer.getData('text/plain');
    if (plain || html) {
      setMode('text');
      p.setText(plain);
      p.setRich(html || null);
    }
  };

  const busy = p.busy;
  const progress = busy?.total ? Math.round(((busy.done ?? 0) / busy.total) * 100) : busy?.stage === 'ocr' ? busy.done ?? 0 : null;

  return (
    <div className="scan-view">
      <header className="hero">
        <h1>{t('heroTitle')}</h1>
        <p>{t('heroSub')}</p>
      </header>

      <div className="mode-tabs" role="tablist" aria-label={t('modeText')}>
        {(
          [
            ['text', 'type', 'modeText'],
            ['file', 'fileText', 'modeFile'],
            ['url', 'globe', 'modeUrl'],
          ] as const
        ).map(([m, icon, label]) => (
          <button key={m} role="tab" aria-selected={mode === m} className={mode === m ? 'on' : ''} onClick={() => setMode(m)}>
            <Icon name={icon} size={18} />
            {t(label)}
          </button>
        ))}
      </div>

      <div
        className={`composer${drag ? ' drag' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={onDrop}
      >
        {mode === 'text' && (
          <>
            <label htmlFor="input" className="sr-only">
              {t('placeholder')}
            </label>
            <textarea
              id="input"
              value={p.text}
              onChange={(e) => {
                p.setText(e.target.value);
                if (p.rich && !e.target.value) p.setRich(null);
              }}
              onPaste={onPaste}
              placeholder={t('placeholder')}
              rows={7}
              spellCheck={false}
              dir="auto"
            />
            {p.rich && (
              <div className="rich-badge">
                <Icon name="layers" size={16} />
                <span>{t('richKept')}</span>
                <button className="link-btn" onClick={() => p.setRich(null)}>
                  {t('richDrop')}
                </button>
              </div>
            )}
            <div className="composer-tools">
              <button className="tool" onClick={paste}>
                <Icon name="clipboard" size={18} />
                {t('paste')}
              </button>
              <button className="tool" onClick={() => fileRef.current?.click()}>
                <Icon name="upload" size={18} />
                {t('modeFile')}
              </button>
              {p.text && (
                <button
                  className="tool ghost"
                  onClick={() => {
                    p.setText('');
                    p.setRich(null);
                  }}
                >
                  <Icon name="x" size={18} />
                  {t('clear')}
                </button>
              )}
            </div>
          </>
        )}

        {mode === 'file' && (
          <div className="dropzone">
            <Icon name="upload" size={34} />
            <strong>{t('fileTitle')}</strong>
            <span className="muted small">{t('fileSub')}</span>
            <div className="row wrap center">
              <button className="btn btn-primary" onClick={() => fileRef.current?.click()} disabled={Boolean(busy)}>
                <Icon name="fileText" size={18} />
                {t('fileChoose')}
              </button>
              <button className="btn btn-ghost" onClick={() => p.onSample('paper')} disabled={Boolean(busy)}>
                <Icon name="book" size={18} />
                {t('fileSample')}
              </button>
            </div>
            <span className="fine">{t('dropHere')}</span>
          </div>
        )}

        {mode === 'url' && (
          <form
            className="url-form"
            onSubmit={(e) => {
              e.preventDefault();
              p.onScanUrl();
            }}
          >
            <label htmlFor="url">{t('urlLabel')}</label>
            <div className="url-row">
              <Icon name="globe" size={20} />
              <input
                id="url"
                className="input"
                type="url"
                inputMode="url"
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                placeholder={t('urlPlaceholder')}
                value={p.url}
                onChange={(e) => p.setUrl(e.target.value)}
              />
            </div>
            <span className="muted small">{t('urlHelp')}</span>
          </form>
        )}

        {busy && (
          <div className="busy-overlay" role="status">
            <div className="spinner" />
            <span>{stageText(busy, t)}</span>
            {progress !== null && (
              <div className="progress">
                <i style={{ width: `${Math.max(4, progress)}%` }} />
              </div>
            )}
          </div>
        )}
        {drag && (
          <div className="drop-hint">
            <Icon name="upload" size={30} />
            {t('dropHere')}
          </div>
        )}
      </div>

      <input
        ref={fileRef}
        type="file"
        hidden
        accept=".pdf,.html,.htm,.txt,.md,.csv,.json,.xml,.eml,image/*,application/pdf,text/html,text/plain"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) {
            setMode('file');
            p.onFile(f);
          }
        }}
      />

      {p.error && (
        <div className="error-box" role="alert">
          <Icon name="alert" size={18} />
          <span>{p.error}</span>
        </div>
      )}

      {mode !== 'file' && (
        <button className="btn btn-primary btn-lg btn-block" onClick={mode === 'url' ? p.onScanUrl : p.onScanText} disabled={Boolean(busy)}>
          {busy ? <span className="spinner sm" /> : <Icon name="filter" size={20} />}
          {busy ? t('scanning') : t('scanBtn')}
        </button>
      )}
      <p className="privacy-line">
        <Icon name="lock" size={14} />
        {mode === 'url' ? t('privacyUrl') : t('privacy')}
      </p>

      {!p.result && (
        <section className="examples">
          <h2>{t('examples')}</h2>
          <div className="chips">
            {SAMPLES.map((s) => (
              <button key={s.id} className="chip" onClick={() => p.onSample(s.id)} disabled={Boolean(busy)}>
                <Icon name={s.icon} size={16} />
                {s.label[lang]}
              </button>
            ))}
          </div>
        </section>
      )}

      <div ref={resultRef} className="result-anchor">
        {p.result && p.prepared && (
          <ResultView prepared={p.prepared} result={p.result} lang={lang} t={t} toast={p.toast} onReset={p.onReset} />
        )}
      </div>
    </div>
  );
}

export const ERR_KEYS: Record<string, UIKey> = {
  network: 'err_network',
  blocked_address: 'err_blocked_address',
  blocked_port: 'err_blocked_port',
  bad_url: 'err_bad_url',
  not_found: 'err_not_found',
  timeout: 'err_timeout',
  pdf_too_large: 'err_pdf_too_large',
  unsupported_type: 'err_unsupported_type',
  rate_limited: 'err_rate_limited',
  too_many_redirects: 'err_too_many_redirects',
  fetch_failed: 'err_fetch_failed',
};
