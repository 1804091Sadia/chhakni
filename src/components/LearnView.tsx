import { ATTACKS, SAFE_TIPS } from '../data/learn.ts';
import type { Lang } from '../engine/types.ts';
import type { T } from '../i18n.ts';
import { Icon } from './Icon.tsx';

export function LearnView({ t, lang, onTry }: { t: T; lang: Lang; onTry: (sampleId: string) => void }) {
  return (
    <div className="stack learn">
      <header className="section-head">
        <h1>{t('learnTitle')}</h1>
        <p className="muted">{t('learnSub')}</p>
      </header>

      <figure className="flow card" aria-label={t('learnTitle')}>
        <div className="flow-step">
          <Icon name="fileText" size={20} />
          <strong>{lang === 'bn' ? 'ওয়েবপেজ / PDF' : 'Web page / PDF'}</strong>
          <span>{lang === 'bn' ? '+ লুকানো নির্দেশ' : '+ a hidden order'}</span>
        </div>
        <div className="flow-arrow">
          <span className="flow-sieve">{lang === 'bn' ? 'ছাঁকনি' : 'Chhakni'}</span>
          <Icon name="arrowRight" size={18} />
        </div>
        <div className="flow-step flow-ai">
          <Icon name="bot" size={20} />
          <strong>{lang === 'bn' ? 'এআই সহকারী' : 'AI assistant'}</strong>
          <span>{lang === 'bn' ? 'আপনার অনুরোধ + সেটি' : 'your request + it'}</span>
        </div>
        <div className="flow-arrow">
          <Icon name="arrowRight" size={18} />
        </div>
        <div className="flow-step flow-bad">
          <Icon name="alert" size={20} />
          <strong>{lang === 'bn' ? 'আক্রমণকারীর লক্ষ্য' : 'Attacker’s goal'}</strong>
          <span>{lang === 'bn' ? 'ভুল উত্তর, তথ্য চুরি' : 'wrong answer, data leak'}</span>
        </div>
      </figure>

      <div className="attack-grid">
        {ATTACKS.map((a) => (
          <article key={a.id} className="card attack">
            <h2 className="card-title">
              <span className="attack-ico">
                <Icon name={a.icon} size={20} />
              </span>
              {a.title[lang]}
            </h2>
            <p>{a.what[lang]}</p>
            <h3>{t('learnReal')}</h3>
            <p className="muted">{a.real[lang]}</p>
            <h3>{t('learnHow')}</h3>
            <p className="muted">{a.how[lang]}</p>
            <button className="btn btn-secondary btn-sm" onClick={() => onTry(a.sample)}>
              <Icon name="play" size={16} />
              {t('tryIt')}
            </button>
          </article>
        ))}
      </div>

      <section className="card card-soft">
        <h2 className="card-title">
          <Icon name="shield" size={20} />
          {t('safeUseTitle')}
        </h2>
        <ul className="tips">
          {SAFE_TIPS.map((tip) => (
            <li key={tip.en}>
              <Icon name="check" size={16} />
              <span>{tip[lang]}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
