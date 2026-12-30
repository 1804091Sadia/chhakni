import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AboutView } from './components/AboutView.tsx';
import { ApiView } from './components/ApiView.tsx';
import { Icon, type IconName, Logo } from './components/Icon.tsx';
import { LearnView } from './components/LearnView.tsx';
import { type Busy, ERR_KEYS, type Mode, ScanView } from './components/ScanView.tsx';
import { sampleById } from './data/samples.ts';
import { scan } from './engine/index.ts';
import type { Lang, ScanResult } from './engine/types.ts';
import { initialLang, makeT, type UIKey } from './i18n.ts';
import { dataUrlToBlob, exitApp, isNative, listenForShares, onBackButton, setSystemBars } from './lib/native.ts';
import { FetchError, fromFile, fromHtml, fromPdf, fromUrl, looksLikeUrl, normalizeUrl, type Prepared, type Progress, UnsupportedFile } from './lib/sources.ts';
import { load, save } from './lib/storage.ts';

export type Tab = 'scan' | 'learn' | 'api' | 'about';
export type ThemePref = 'system' | 'light' | 'dark';

const TABS: { id: Tab; icon: IconName; label: UIKey }[] = [
  { id: 'scan', icon: 'filter', label: 'navScan' },
  { id: 'learn', icon: 'book', label: 'navLearn' },
  { id: 'api', icon: 'code', label: 'navApi' },
  { id: 'about', icon: 'info', label: 'navAbout' },
];

// ?debug exposes the last scan as window.__chhakni (for testing)
const DEBUG = typeof location !== 'undefined' && new URLSearchParams(location.search).has('debug');

const prefersDark = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches;

export function App() {
  const [lang, setLang] = useState<Lang>(initialLang);
  const [theme, setTheme] = useState<ThemePref>(() => load<ThemePref>('chhakni.theme', 'system'));
  const [tab, setTab] = useState<Tab>('scan');
  const [mode, setMode] = useState<Mode>('text');
  const [text, setText] = useState('');
  const [rich, setRich] = useState<string | null>(null);
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState<Busy | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [prepared, setPrepared] = useState<Prepared | null>(null);
  const [result, setResult] = useState<ScanResult | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  const t = useMemo(() => makeT(lang), [lang]);

  useEffect(() => {
    save('chhakni.lang', lang);
    document.documentElement.lang = lang;
    document.title = lang === 'bn' ? 'ছাঁকনি · এআই-এর আগে যাচাই' : 'Chhakni · Prompt-injection checker';
  }, [lang]);

  useEffect(() => {
    save('chhakni.theme', theme);
    const root = document.documentElement;
    if (theme === 'system') delete root.dataset.theme;
    else root.dataset.theme = theme;
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && prefersDark());
      setSystemBars(dark);
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0F0D1A' : '#F6F5FB');
    };
    apply();
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    mq?.addEventListener?.('change', apply);
    return () => mq?.removeEventListener?.('change', apply);
  }, [theme]);

  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  const toastTimer = useRef<number | undefined>(undefined);
  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3000);
  }, []);

  const progress: Progress = useCallback((stage, done, total) => setBusy({ stage, done, total }), []);

  const finish = useCallback((p: Prepared) => {
    setBusy({ stage: 'scanning' });
    // let the "scanning" state paint before the (synchronous) engine runs
    window.setTimeout(() => {
      const r = scan({ text: p.text, regions: p.regions, quotes: p.quotes, source: p.source });
      if (DEBUG) (window as unknown as { __chhakni?: unknown }).__chhakni = { p, r };
      setPrepared(p);
      setResult(r);
      setBusy(null);
    }, 16);
  }, []);

  const fail = useCallback(
    (e: unknown) => {
      setBusy(null);
      if (e instanceof UnsupportedFile) setError(t('errUnsupported'));
      else if (e instanceof FetchError) {
        if (e.code.startsWith('upstream_')) setError(t('err_upstream', { code: e.code.slice(9) }));
        else setError(t(ERR_KEYS[e.code] ?? 'err_fetch_failed'));
      } else setError(t('errFile'));
    },
    [t],
  );

  const begin = () => {
    setError(null);
    setResult(null);
    setPrepared(null);
  };

  const scanText = useCallback(
    async (txt: string, html: string | null) => {
      begin();
      if (!txt.trim() && !html) {
        setError(t('errEmpty'));
        return;
      }
      if (html) {
        setBusy({ stage: 'scanning' });
        try {
          finish(await fromHtml(html));
        } catch {
          finish({ text: txt, regions: [], source: 'text' });
        }
        return;
      }
      if (looksLikeUrl(txt)) {
        setMode('url');
        setUrl(txt.trim());
      }
      finish({ text: txt, regions: [], source: 'text' });
    },
    [finish, t],
  );

  const scanFile = useCallback(
    async (f: File) => {
      begin();
      setBusy({ stage: 'reading' });
      try {
        finish(await fromFile(f, progress));
      } catch (e) {
        fail(e);
      }
    },
    [fail, finish, progress],
  );

  const scanUrl = useCallback(
    async (raw: string) => {
      begin();
      if (!raw.trim()) {
        setError(t('errUrlEmpty'));
        return;
      }
      setBusy({ stage: 'fetching' });
      try {
        finish(await fromUrl(normalizeUrl(raw), progress));
      } catch (e) {
        fail(e);
      }
    },
    [fail, finish, progress, t],
  );

  const loadSample = useCallback(
    async (id: string) => {
      const s = sampleById(id);
      if (!s) return;
      setTab('scan');
      begin();
      if (s.kind === 'pdf') {
        setMode('file');
        setBusy({ stage: 'reading' });
        try {
          const res = await fetch(s.content());
          finish(await fromPdf(await res.arrayBuffer(), s.content().split('/').pop() ?? 'sample.pdf', progress));
        } catch (e) {
          fail(e);
        }
        return;
      }
      setMode('text');
      const content = s.content();
      if (s.kind === 'html') {
        // Show what a person would see; keep the formatting (with its hidden parts) for the scan.
        setBusy({ stage: 'scanning' });
        try {
          const p = await fromHtml(content);
          let visible = '';
          let at = 0;
          for (const r of p.regions) {
            visible += p.text.slice(at, r.start);
            at = r.end;
          }
          visible += p.text.slice(at);
          setText(visible.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim());
          setRich(content);
          finish(p);
        } catch (e) {
          fail(e);
        }
        return;
      }
      setText(content);
      setRich(null);
      finish({ text: content, regions: [], source: 'text' });
    },
    [fail, finish, progress],
  );

  const reset = useCallback(() => {
    setResult(null);
    setPrepared(null);
    setError(null);
    setText('');
    setRich(null);
    setUrl('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const live = useRef({ tab, result, scanText, scanFile, scanUrl, loadSample, showToast, t });
  live.current = { tab, result, scanText, scanFile, scanUrl, loadSample, showToast, t };

  // Deep links (?tab=…, ?sample=…), the PWA share target (?title&text&url) and Android shares.
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const sample = p.get('sample');
    const tabParam = p.get('tab') as Tab | null;
    const sharedUrl = p.get('url')?.trim() ?? '';
    const sharedText = [p.get('title'), p.get('text')]
      .filter((x): x is string => Boolean(x && x.trim()))
      .join('\n')
      .trim();
    if (sample) void live.current.loadSample(sample);
    else if (sharedUrl && !sharedText) {
      setMode('url');
      setUrl(sharedUrl);
      void live.current.scanUrl(sharedUrl);
    } else if (sharedText || sharedUrl) {
      const all = [sharedText, sharedUrl].filter(Boolean).join('\n');
      setText(all);
      void live.current.scanText(all, null);
    } else if (tabParam && TABS.some((x) => x.id === tabParam)) setTab(tabParam);
    if (sample || sharedText || sharedUrl || tabParam) window.history.replaceState(null, '', window.location.pathname);

    return listenForShares((d) => {
      setTab('scan');
      if (d.kind === 'text' && d.text) {
        const txt = d.text.trim();
        if (looksLikeUrl(txt)) {
          setMode('url');
          setUrl(txt);
          void live.current.scanUrl(txt);
        } else {
          setMode('text');
          setText(d.text);
          setRich(null);
          void live.current.scanText(d.text, null);
        }
        live.current.showToast(live.current.t('sharedIn'));
      } else if (d.dataUrl) {
        void dataUrlToBlob(d.dataUrl).then((blob) => {
          const file = new File([blob], d.name || (d.kind === 'image' ? 'shared-image.png' : 'shared-file'), { type: d.mime || blob.type });
          setMode('file');
          void live.current.scanFile(file);
          live.current.showToast(live.current.t('sharedIn'));
        });
      }
    });
  }, []);

  useEffect(() => {
    let off = () => {};
    void onBackButton(() => {
      const s = live.current;
      if (s.tab === 'scan' && s.result) {
        setResult(null);
        window.scrollTo({ top: 0 });
      } else if (s.tab !== 'scan') setTab('scan');
      else void exitApp();
    }).then((f) => (off = f));
    return () => off();
  }, []);

  const goTab = (id: Tab) => {
    setTab(id);
    window.scrollTo({ top: 0 });
  };

  const cycleTheme = () => setTheme((th) => (th === 'system' ? 'light' : th === 'light' ? 'dark' : 'system'));
  const themeIcon: IconName = theme === 'system' ? 'monitor' : theme === 'light' ? 'sun' : 'moon';
  const themeLabel = t(theme === 'system' ? 'themeSystem' : theme === 'light' ? 'themeLight' : 'themeDark');

  return (
    <div className={`app${isNative ? ' is-native' : ''}`}>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <header className="topbar">
        <div className="topbar-inner">
          <button className="brand" onClick={() => goTab('scan')} aria-label={t('appName')}>
            <Logo size={34} />
            <span className="brand-text">
              <strong>{lang === 'bn' ? 'ছাঁকনি' : 'Chhakni'}</strong>
              <small>{t('tagline')}</small>
            </span>
          </button>

          <nav className="tabs-desktop" aria-label="Main">
            {TABS.map((x) => (
              <button key={x.id} className={`tab-pill${tab === x.id ? ' active' : ''}`} onClick={() => goTab(x.id)} aria-current={tab === x.id ? 'page' : undefined}>
                <Icon name={x.icon} size={18} />
                {t(x.label)}
              </button>
            ))}
          </nav>

          <div className="top-actions">
            <div className="seg" role="group" aria-label={t('language')}>
              <button className={lang === 'bn' ? 'on' : ''} onClick={() => setLang('bn')} aria-pressed={lang === 'bn'} lang="bn">
                বাং
              </button>
              <button className={lang === 'en' ? 'on' : ''} onClick={() => setLang('en')} aria-pressed={lang === 'en'} lang="en">
                EN
              </button>
            </div>
            <button className="icon-btn" onClick={cycleTheme} aria-label={`${t('theme')}: ${themeLabel}`} title={`${t('theme')}: ${themeLabel}`}>
              <Icon name={themeIcon} size={20} />
            </button>
          </div>
        </div>
      </header>

      {!online && (
        <div className="offline-bar" role="status">
          <Icon name="wifiOff" size={16} /> {t('offline')}
        </div>
      )}

      <main className="main" id="main">
        {tab === 'scan' && (
          <ScanView
            t={t}
            lang={lang}
            mode={mode}
            setMode={setMode}
            text={text}
            setText={setText}
            rich={rich}
            setRich={setRich}
            url={url}
            setUrl={setUrl}
            busy={busy}
            error={error}
            prepared={prepared}
            result={result}
            onScanText={() => void scanText(text, rich)}
            onScanUrl={() => void scanUrl(url)}
            onFile={(f) => void scanFile(f)}
            onSample={(id) => void loadSample(id)}
            onReset={reset}
            toast={showToast}
          />
        )}
        {tab === 'learn' && <LearnView t={t} lang={lang} onTry={(id) => void loadSample(id)} />}
        {tab === 'api' && <ApiView t={t} toast={showToast} />}
        {tab === 'about' && <AboutView t={t} lang={lang} setLang={setLang} theme={theme} setTheme={setTheme} />}
      </main>

      <nav className="bottom-nav" aria-label="Main">
        {TABS.map((x) => (
          <button key={x.id} className={tab === x.id ? 'active' : ''} onClick={() => goTab(x.id)} aria-current={tab === x.id ? 'page' : undefined}>
            <span className="nav-ico">
              <Icon name={x.icon} size={22} />
            </span>
            <span className="nav-label">{t(x.label)}</span>
          </button>
        ))}
      </nav>

      <div className={`toast${toast ? ' show' : ''}`} role="status" aria-live="polite">
        {toast}
      </div>
    </div>
  );
}
