import { useEffect, useState } from 'react';
import { APK_URL, APP_VERSION, REPO_URL } from '../config.ts';
import { RULE_COUNT } from '../engine/index.ts';
import { num } from '../engine/messages.ts';
import type { Lang } from '../engine/types.ts';
import type { T } from '../i18n.ts';
import { isNative } from '../lib/native.ts';
import { canInstall, isIos, isStandalone, onInstallChange, promptInstall } from '../lib/pwa.ts';
import type { ThemePref } from '../App.tsx';
import { Icon, Logo } from './Icon.tsx';

export function AboutView({
  t,
  lang,
  setLang,
  theme,
  setTheme,
}: {
  t: T;
  lang: Lang;
  setLang: (l: Lang) => void;
  theme: ThemePref;
  setTheme: (th: ThemePref) => void;
}) {
  const [installable, setInstallable] = useState(canInstall());
  useEffect(() => onInstallChange(() => setInstallable(canInstall())), []);
  const rules = num(RULE_COUNT + 12, lang);

  return (
    <div className="stack about">
      <header className="about-hero card">
        <Logo size={64} />
        <div>
          <h1>{t('aboutTitle')}</h1>
          <p>{t('aboutBody')}</p>
        </div>
      </header>

      <section className="card">
        <h2 className="card-title">
          <Icon name="alert" size={20} />
          {t('aboutWhyTitle')}
        </h2>
        <p>{t('aboutWhy')}</p>
      </section>

      <section className="card">
        <h2 className="card-title">
          <Icon name="lock" size={20} />
          {t('privacyTitle')}
        </h2>
        <p>{t('privacyBody')}</p>
      </section>

      <section className="card">
        <h2 className="card-title">
          <Icon name="layers" size={20} />
          {t('howTitle')}
        </h2>
        <ol className="how">
          <li>{t('how1')}</li>
          <li>{t('how2')}</li>
          <li>{t('how3', { rules })}</li>
          <li>{t('how4')}</li>
        </ol>
      </section>

      <section className="card">
        <h2 className="card-title">
          <Icon name="book" size={20} />
          {t('researchTitle')}
        </h2>
        <p>{t('researchBody')}</p>
      </section>

      {!isNative && (
        <section className="card">
          <h2 className="card-title">
            <Icon name="smartphone" size={20} />
            {t('getApp')}
          </h2>
          <div className="row wrap">
            <a className="btn btn-primary" href={APK_URL}>
              <Icon name="download" size={18} />
              {t('androidApk')}
            </a>
            {installable && !isStandalone() && (
              <button className="btn btn-secondary" onClick={() => void promptInstall()}>
                <Icon name="smartphone" size={18} />
                {t('installPwa')}
              </button>
            )}
          </div>
          {isIos() && !isStandalone() && <p className="fine">Safari → Share → Add to Home Screen</p>}
        </section>
      )}

      <section className="card">
        <h2 className="card-title">
          <Icon name="monitor" size={20} />
          {t('settings')}
        </h2>
        <div className="setting">
          <span>{t('language')}</span>
          <div className="seg" role="group" aria-label={t('language')}>
            <button className={lang === 'bn' ? 'on' : ''} onClick={() => setLang('bn')} lang="bn">
              বাংলা
            </button>
            <button className={lang === 'en' ? 'on' : ''} onClick={() => setLang('en')} lang="en">
              English
            </button>
          </div>
        </div>
        <div className="setting">
          <span>{t('theme')}</span>
          <div className="seg" role="group" aria-label={t('theme')}>
            {(['system', 'light', 'dark'] as const).map((th) => (
              <button key={th} className={theme === th ? 'on' : ''} onClick={() => setTheme(th)}>
                {t(th === 'system' ? 'themeSystem' : th === 'light' ? 'themeLight' : 'themeDark')}
              </button>
            ))}
          </div>
        </div>
      </section>

      <footer className="about-foot">
        <a className="link-btn" href={REPO_URL} target="_blank" rel="noopener noreferrer">
          <Icon name="code" size={16} />
          {t('sourceCode')}
        </a>
        <p className="fine">
          {t('version')} {APP_VERSION} · {t('madeBy')}
        </p>
      </footer>
    </div>
  );
}
