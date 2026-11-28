import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { Avatar } from '@/components/Avatar';
import { Footer } from '@/components/Footer';
import { StartButton } from '@/components/StartButton';
import { ModeCards } from '@/components/ModeCards';
import { Icon, type IconName } from '@/components/Icon';
import { OTHER_AVATAR, YOU_AVATAR } from '@/lib/demo-avatars';
import { HideForVolunteers } from '@/components/HideForVolunteers';

const TRUST_ICONS: IconName[] = ['eyeOff', 'clock', 'users'];
const SAFETY_ICONS: IconName[] = ['clock', 'lock', 'flag'];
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
  const tChat = await getTranslations('chat');
  const tSafety = await getTranslations('safety');
  const demo = t.raw('demo.lines') as string[];
  const trust = t.raw('trust') as string[];
  const isNotList = t.raw('isNot.items') as string[];
  const safety = t.raw('safety.items') as Array<{ title: string; text: string }>;
  const partner = t('demo.handleRight');
  const volunteerSteps = t.raw('volunteer.steps') as string[];

  return (
    <>
      {/* Hero: the product itself. You (leaf) share; the other person (moon) listens. */}
      <section className="hero-glow">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 pb-16 pt-12 sm:px-6 md:grid-cols-[1.08fr_1fr] md:pb-24 md:pt-20">
          <div>
            <h1 className="text-[clamp(2.4rem,1.3rem+4.4vw,4.5rem)] font-[680] leading-[1.02] tracking-[-0.035em] text-balance">
              {t('title')}
            </h1>
            <p className="mt-6 max-w-[33rem] text-lg leading-relaxed text-slate">{t('lead')}</p>
            {/* The site's two paths: talk now, or train to listen. */}
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <StartButton />
              <HideForVolunteers>
                <Link href="/volunteer" className="btn btn-quiet h-12 px-6 text-[1.05rem]">
                  <Icon name="heart" size={19} />
                  {t('becomeVolunteer')}
                </Link>
              </HideForVolunteers>
            </div>
            <ul className="mt-9 flex flex-wrap gap-x-6 gap-y-3 text-[0.95rem]">
              {trust.map((item, i) => (
                <li key={item} className="flex items-center gap-2">
                  <Icon name={TRUST_ICONS[i]} size={18} className="text-lagoon" />
                  {item}
                </li>
              ))}
            </ul>
            <Link
              href="/restore"
              className="tap-target mt-5 inline-flex min-h-9 items-center text-sm text-slate underline decoration-line underline-offset-4 hover:text-ink"
            >
              {t('haveKey')}
            </Link>
          </div>

          <figure aria-label={t('demo.label')} className="surface p-5 shadow-[0_40px_80px_-40px_rgba(29,38,51,0.45)] sm:p-7">
            <div className="flex items-center gap-3 border-b border-line-soft pb-4">
              <Avatar avatar={OTHER_AVATAR} size={36} />
              <div className="min-w-0">
                <p className="font-semibold leading-tight">{partner}</p>
                <p className="text-sm text-slate">{t('demo.status')}</p>
              </div>
              <Icon name="lock" size={18} className="ml-auto text-slate" label={t('demo.private')} />
            </div>
            {/* The same role line the real chat shows. */}
            <p className="-mx-5 mb-5 flex items-center justify-center gap-2 border-b border-line-soft bg-lagoon-soft/60 px-4 py-1.5 text-center text-sm text-lagoon-strong sm:-mx-7">
              <Icon name="chat" size={16} />
              {tChat('roles.talker', { handle: partner })}
            </p>
            <div className="space-y-3" aria-hidden="true">
              {demo.map((line, i) => {
                const mine = i % 2 === 0;
                return (
                  <div key={i} className={`hero-line flex items-end gap-2.5 ${mine ? 'flex-row-reverse' : ''}`} style={{ animationDelay: `${300 + i * 700}ms` }}>
                    <Avatar avatar={mine ? YOU_AVATAR : OTHER_AVATAR} size={30} />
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
            </div>
            <p className="sr-only">{demo.join(' ')}</p>
            <figcaption className="mt-5 text-sm text-slate">{t('demo.caption')}</figcaption>
          </figure>
        </div>
      </section>

      {/* The three ways to talk: each card opens the chat entry screen with that mode chosen. */}
      <section aria-labelledby="modes" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <h2 id="modes" className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
          {t('modes.title')}
        </h2>
        <p className="mt-3 max-w-prose leading-relaxed text-slate">{t('modes.text')}</p>
        <div className="mt-8">
          <ModeCards linkPrefix="/talk?mode=" />
        </div>
      </section>

      {/* Volunteers: the course and quiz, as the second main path through the site (not shown to volunteers). */}
      <HideForVolunteers>
      <section aria-labelledby="volunteer" className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="rounded-[2rem] bg-lagoon-soft/70 px-6 py-12 text-center sm:px-10 md:py-16">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-lagoon text-on-lagoon">
            <Icon name="heart" size={26} />
          </span>
          <h2 id="volunteer" className="mx-auto mt-5 max-w-2xl text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
            {t('volunteer.title')}
          </h2>
          <p className="mx-auto mt-4 max-w-[56ch] text-[1.05rem] leading-relaxed text-slate">{t('volunteer.text')}</p>
          <ol className="mx-auto mt-10 grid max-w-4xl grid-cols-2 gap-x-4 gap-y-7 md:grid-cols-4">
            {volunteerSteps.map((step, i) => (
              <li key={step} className="flex flex-col items-center gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-full bg-paper font-semibold text-lagoon-strong tabular-nums ring-1 ring-line-soft">
                  {i + 1}
                </span>
                <span className="max-w-[16ch] font-medium leading-snug">{step}</span>
              </li>
            ))}
          </ol>
          <Link href="/volunteer" className="btn btn-primary mt-10 h-12 px-7 text-[1.05rem]">
            {t('volunteer.cta')}
            <Icon name="arrowRight" size={19} />
          </Link>
        </div>
      </section>
      </HideForVolunteers>

      {/* Safety, shown rather than told: a phone number stopped before it is sent. */}
      <section aria-labelledby="safety" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <h2 id="safety" className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
          {t('safety.title')}
        </h2>
        <div className="mt-10 grid items-start gap-12 md:grid-cols-[1fr_1.05fr] md:gap-16">
          <figure aria-label={t('safety.demo.label')} className="surface p-5 shadow-[0_30px_60px_-40px_rgba(29,38,51,0.4)] sm:p-6">
            <div className="notice notice-urgent flex gap-3 text-[0.95rem]">
              <Icon name="shield" size={20} className="mt-0.5 text-ember" />
              <p className="font-semibold">{tSafety('blocked.pii_blocked')}</p>
            </div>
            <div className="mt-3 flex items-center gap-2 rounded-[1.5rem] border-[1.5px] border-line bg-paper p-1.5 pl-4">
              <span className="flex-1 py-2 leading-snug">{t('safety.demo.message')}</span>
              <span aria-hidden="true" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-lagoon text-on-lagoon opacity-40">
                <Icon name="send" size={19} />
              </span>
            </div>
            <figcaption className="mt-4 text-sm text-slate">{t('safety.demo.caption')}</figcaption>
          </figure>

          <dl className="space-y-7">
            {safety.map((item, i) => (
              <div key={item.title}>
                <dt className="flex items-center gap-2.5 text-lg font-semibold">
                  <Icon name={SAFETY_ICONS[i]} size={20} className="text-lagoon" />
                  {item.title}
                </dt>
                <dd className="mt-1 max-w-[52ch] pl-[1.875rem] leading-relaxed text-slate">{item.text}</dd>
              </div>
            ))}
          </dl>
        </div>

        {/* Honest about limits: what SafeSpace is not. */}
        <div className="mt-14 border-t border-line pt-8">
          <h3 className="text-lg font-semibold">{t('isNot.title')}</h3>
          <ul className="mt-4 grid gap-x-12 gap-y-3 leading-relaxed md:grid-cols-2">
            {isNotList.map((item) => (
              <li key={item} className="flex gap-3">
                <span aria-hidden="true" className="mt-3 h-0.5 w-3 shrink-0 rounded bg-slate" />
                {item}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Anonymity: the avatar system is the illustration. */}
      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="grid items-center gap-10 md:grid-cols-[auto_1fr] md:gap-16">
          <div aria-hidden="true" className="grid grid-cols-4 gap-3 pb-3">
            {SHAPES.map((a, i) => (
              <Avatar key={a.shape} size={60} avatar={a} className={i % 2 === 1 ? 'translate-y-3' : ''} />
            ))}
          </div>
          <div>
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">{t('anon.title')}</h2>
            <p className="mt-4 max-w-[58ch] text-[1.05rem] leading-relaxed text-slate">{t('anon.text')}</p>
          </div>
        </div>
      </section>

      {/* Closing call to action: the strongest ending on the page. */}
      <section className="mx-auto max-w-6xl px-4 pt-16 text-center sm:px-6">
        <h2 className="mx-auto max-w-2xl text-3xl font-semibold tracking-tight text-balance sm:text-4xl">{t('closing.title')}</h2>
        <p className="mx-auto mt-3 max-w-xl text-slate">
          {t.rich('closing.text', {
            link: (chunks) => (
              <Link href="/help" className="link sm:whitespace-nowrap">
                {chunks}
              </Link>
            ),
          })}
        </p>
        <div className="mt-7 flex justify-center">
          <StartButton />
        </div>
      </section>

      <Footer />
    </>
  );
}
