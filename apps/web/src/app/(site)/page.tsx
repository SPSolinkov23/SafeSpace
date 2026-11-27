import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import type { Avatar as AvatarData } from '@liberhack/shared';
import { Avatar } from '@/components/Avatar';
import { Footer } from '@/components/Footer';
import { StartButtons } from '@/components/StartButton';
import { Icon, type IconName } from '@/components/Icon';

const LEFT: AvatarData = { color: '#5B8C85', shape: 'leaf' };
const RIGHT: AvatarData = { color: '#8E7CC3', shape: 'moon' };
const TRUST_ICONS: IconName[] = ['eyeOff', 'clock', 'users'];
const SAFETY_ICONS: IconName[] = ['clock', 'lock', 'users', 'flag'];
const SHAPES = [
  { shape: 'circle', color: '#6C8EBF' },
  { shape: 'triangle', color: '#C98B6B' },
  { shape: 'hexagon', color: '#5FA8A0' },
  { shape: 'drop', color: '#B5728A' },
  { shape: 'star', color: '#D4A24C' },
  { shape: 'square', color: '#7A9E5B' },
  { shape: 'flower', color: '#8E7CC3' },
  { shape: 'diamond', color: '#4F7CAC' },
] as const;

export default async function LandingPage() {
  const t = await getTranslations('landing');
  const demo = t.raw('demo.lines') as string[];
  const trust = t.raw('trust') as string[];
  const steps = t.raw('steps.items') as Array<{ title: string; text: string }>;
  const isList = t.raw('is.items') as string[];
  const isNotList = t.raw('isNot.items') as string[];
  const safety = t.raw('safety.items') as Array<{ title: string; text: string }>;
  const typingDelay = 300 + demo.length * 650;

  return (
    <>
      {/* Hero: the product itself, two anonymous shapes in conversation. */}
      <section className="hero-glow">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 pb-16 pt-12 sm:px-6 md:grid-cols-[1.08fr_1fr] md:pb-24 md:pt-20">
          <div>
            <h1 className="text-[clamp(2.4rem,1.3rem+4.4vw,4.5rem)] font-[680] leading-[1.02] tracking-[-0.035em] text-balance">
              {t('title')}
            </h1>
            <p className="mt-6 max-w-[33rem] text-lg leading-relaxed text-slate">{t('lead')}</p>
            <div className="mt-8">
              <StartButtons />
            </div>
            <ul className="mt-9 flex flex-wrap gap-x-6 gap-y-3 text-[0.95rem]">
              {trust.map((item, i) => (
                <li key={item} className="flex items-center gap-2">
                  <Icon name={TRUST_ICONS[i]} size={18} className="text-lagoon" />
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <figure aria-label={t('demo.label')} className="surface p-5 shadow-[0_40px_80px_-40px_rgba(29,38,51,0.45)] sm:p-7">
            <div className="mb-5 flex items-center gap-3 border-b border-line-soft pb-4">
              <Avatar avatar={LEFT} size={36} />
              <div className="min-w-0">
                <p className="font-semibold leading-tight">{t('demo.handleLeft')}</p>
                <p className="text-sm text-slate">{t('demo.status')}</p>
              </div>
              <Icon name="lock" size={18} className="ml-auto text-slate" label={t('demo.private')} />
            </div>
            <div className="space-y-3" aria-hidden="true">
              {demo.map((line, i) => {
                const mine = i % 2 === 1;
                return (
                  <div key={i} className={`hero-line flex items-end gap-2.5 ${mine ? 'flex-row-reverse' : ''}`} style={{ animationDelay: `${300 + i * 650}ms` }}>
                    <Avatar avatar={mine ? RIGHT : LEFT} size={30} />
                    <p
                      className={`max-w-[80%] rounded-[1.25rem] px-4 py-2.5 leading-snug ${
                        mine ? 'rounded-br-md bg-lagoon text-on-lagoon' : 'rounded-bl-md bg-fog'
                      }`}
                    >
                      {line}
                    </p>
                  </div>
                );
              })}
              <div className="hero-line flex items-end gap-2.5" style={{ animationDelay: `${typingDelay}ms` }}>
                <Avatar avatar={LEFT} size={30} />
                <span className="flex gap-1 rounded-[1.25rem] rounded-bl-md bg-fog px-4 py-3.5">
                  <span className="typing-dot h-1.5 w-1.5 rounded-full bg-slate" />
                  <span className="typing-dot h-1.5 w-1.5 rounded-full bg-slate" />
                  <span className="typing-dot h-1.5 w-1.5 rounded-full bg-slate" />
                </span>
              </div>
            </div>
            <p className="sr-only">{demo.join(' ')}</p>
            <figcaption className="mt-5 text-sm text-slate">{t('demo.caption')}</figcaption>
          </figure>
        </div>
      </section>

      {/* How it works: a real sequence, so it is numbered. */}
      <section aria-labelledby="steps" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <h2 id="steps" className="text-2xl font-semibold tracking-tight sm:text-3xl">
          {t('steps.title')}
        </h2>
        <ol className="mt-8 grid gap-8 md:grid-cols-3 md:gap-10">
          {steps.map((step, i) => (
            <li key={step.title} className="relative">
              <span className="text-[3.25rem] font-[680] leading-none tracking-tight text-lagoon/30 tabular-nums">{i + 1}</span>
              <h3 className="mt-2 text-lg font-semibold">{step.title}</h3>
              <p className="mt-1.5 max-w-[34ch] leading-relaxed text-slate">{step.text}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* What it is / isn't */}
      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="grid gap-10 md:grid-cols-2 md:gap-16">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight">{t('is.title')}</h2>
            <ul className="mt-5 space-y-3.5 text-[1.05rem] leading-relaxed">
              {isList.map((item) => (
                <li key={item} className="flex gap-3">
                  <Icon name="check" size={20} className="mt-0.5 text-lagoon" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h2 className="text-2xl font-semibold tracking-tight">{t('isNot.title')}</h2>
            <ul className="mt-5 space-y-3.5 text-[1.05rem] leading-relaxed">
              {isNotList.map((item) => (
                <li key={item} className="flex gap-3">
                  <span aria-hidden="true" className="mt-3 h-0.5 w-3 shrink-0 rounded bg-slate" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Anonymity */}
      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="grid items-center gap-10 md:grid-cols-[auto_1fr] md:gap-16">
          <div aria-hidden="true" className="grid grid-cols-4 gap-3">
            {SHAPES.map((a, i) => (
              <Avatar key={a.shape} size={60} avatar={a} className={i % 3 === 1 ? 'translate-y-3' : ''} />
            ))}
          </div>
          <div>
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">{t('anon.title')}</h2>
            <p className="mt-4 max-w-[58ch] text-[1.05rem] leading-relaxed text-slate">{t('anon.text')}</p>
          </div>
        </div>
      </section>

      {/* Safety */}
      <section aria-labelledby="safety" className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <h2 id="safety" className="text-2xl font-semibold tracking-tight sm:text-3xl">
          {t('safety.title')}
        </h2>
        <dl className="mt-8 grid gap-x-16 gap-y-8 md:grid-cols-2">
          {safety.map((item, i) => (
            <div key={item.title} className="flex gap-4">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-lagoon-soft text-lagoon-strong">
                <Icon name={SAFETY_ICONS[i]} size={21} />
              </span>
              <div>
                <dt className="text-lg font-semibold">{item.title}</dt>
                <dd className="mt-1 max-w-[50ch] leading-relaxed text-slate">{item.text}</dd>
              </div>
            </div>
          ))}
        </dl>
      </section>

      {/* Volunteers */}
      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="flex flex-col gap-6 rounded-[1.75rem] bg-ink p-7 text-fog sm:p-10 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight">{t('volunteer.title')}</h2>
            <p className="mt-3 max-w-[58ch] leading-relaxed opacity-80">{t('volunteer.text')}</p>
          </div>
          <Link href="/volunteer" className="btn shrink-0 bg-fog text-ink hover:bg-paper">
            <Icon name="heart" size={18} />
            {t('volunteer.cta')}
          </Link>
        </div>
      </section>

      {/* Closing call to action */}
      <section className="mx-auto max-w-6xl px-4 pb-4 pt-12 text-center sm:px-6">
        <h2 className="mx-auto max-w-2xl text-3xl font-semibold tracking-tight text-balance sm:text-4xl">{t('closing.title')}</h2>
        <p className="mx-auto mt-3 max-w-xl text-slate">
          {t.rich('closing.text', {
            link: (chunks) => (
              <Link href="/help" className="link">
                {chunks}
              </Link>
            ),
          })}
        </p>
        <div className="mt-7 flex justify-center">
          <StartButtons secondary={false} />
        </div>
      </section>

      <Footer />
    </>
  );
}
