import type { CSSProperties } from 'react';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { Avatar } from '@/components/Avatar';
import { Footer } from '@/components/Footer';
import { StartButton } from '@/components/StartButton';
import { ModeCards } from '@/components/ModeCards';
import { Icon, type IconName } from '@/components/Icon';
import { OTHER_AVATAR, YOU_AVATAR } from '@/lib/demo-avatars';
import { HideForVolunteers } from '@/components/HideForVolunteers';
import { IdentityShuffle } from '@/components/IdentityShuffle';
import { SafetyDemo } from '@/components/SafetyDemo';

const TRUST_ICONS: IconName[] = ['eyeOff', 'clock', 'users'];
const SAFETY_ICONS: IconName[] = ['clock', 'lock', 'flag'];
const SHAPES = [
  { shape: 'circle', color: '#B04F27' },
  { shape: 'triangle', color: '#766458' },
  { shape: 'hexagon', color: '#A0722C' },
  { shape: 'drop', color: '#4F3A2E' },
  { shape: 'star', color: '#A4603E' },
  { shape: 'square', color: '#7F3B36' },
  { shape: 'flower', color: '#9A4430' },
  { shape: 'diamond', color: '#7D5B3F' },
] as const;

/**
 * When each line of the hero conversation appears (ms after load). Every line of theirs is
 * preceded by their typing dots (TYPING, in order).
 */
const DEMO_AT = [500, 1900, 3000, 4500];
const TYPING = [
  { at: 1000, for: 950 },
  { at: 3500, for: 1050 },
];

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
      {/* Phones: words and actions, then the chat, then the reassurances. Desktop: words over reassurances on the left, the chat on the right. */}
      <section id="hero" className="mx-auto grid max-w-6xl gap-y-10 px-4 pb-20 pt-8 sm:px-6 md:grid-cols-[1fr_minmax(0,30rem)] md:grid-rows-[auto_auto] md:gap-x-12 md:gap-y-9 md:pb-28 md:pt-20 lg:grid-cols-[1fr_32rem] lg:gap-x-12">
        <div className="md:col-start-1 md:row-start-1 md:self-end">
          <h1 className="text-[clamp(2.6rem,1.2rem+5vw,5.1rem)] leading-[1.04] text-balance">
            {/* One block per sentence, so a line never breaks across the full stop; the second is set in italic. */}
            {t('title')
              .split(/(?<=[.!?])\s+/)
              .map((sentence, i) => (
                <span key={sentence} className={`enter block ${i > 0 ? 'italic text-slate' : ''}`} style={{ '--i': i } as CSSProperties}>
                  {sentence}
                </span>
              ))}
          </h1>
          <p className="enter mt-6 max-w-[33rem] text-lg leading-relaxed text-slate" style={{ '--i': 2 } as CSSProperties}>
            {t('lead')}
          </p>
          {/* The site's two paths: talk now, or train to listen. */}
          <div className="enter mt-8 flex flex-wrap items-center gap-3" style={{ '--i': 3 } as CSSProperties}>
            <StartButton id="start" />
            <HideForVolunteers>
              <Link href="/volunteer" className="btn btn-quiet h-12 px-6 text-[1.05rem]">
                <Icon name="heart" size={19} />
                {t('becomeVolunteer')}
              </Link>
            </HideForVolunteers>
          </div>
        </div>

        {/* The conversation, at close to its real size: no frame, no window, just the exchange. */}
        <figure aria-label={t('demo.label')} className="w-full md:col-start-2 md:row-span-2 md:row-start-1 md:self-center">
          <div className="enter flex items-center gap-3 border-b border-line pb-4" style={{ '--i': 1 } as CSSProperties}>
            <Avatar avatar={OTHER_AVATAR} size={40} />
            <div className="min-w-0">
              <p className="font-semibold leading-tight">{partner}</p>
              <p className="text-sm text-slate">{t('demo.status')}</p>
            </div>
            <Icon name="lock" size={18} className="ml-auto text-slate" label={t('demo.private')} />
          </div>
          {/* The same role line the real chat shows. */}
          <p
            className="enter mx-auto mt-5 flex w-fit items-center justify-center gap-2 rounded-full bg-clay px-3.5 py-1 text-center text-sm text-ink"
            style={{ '--i': 2 } as CSSProperties}
          >
            <Icon name="chat" size={16} />
            {tChat('roles.talker', { handle: partner })}
          </p>
          {/* The exchange plays out once on load, the way a real one does: a line, the other person typing, their answer. */}
          <div className="mt-6 space-y-3.5" aria-hidden="true">
            {demo.map((line, i) => {
              const mine = i % 2 === 0;
              const at = DEMO_AT[i] ?? 0;
              const typing = mine ? undefined : TYPING[(i - 1) / 2];
              return (
                <div key={i} className={`relative flex items-end gap-2.5 ${mine ? 'flex-row-reverse' : ''}`}>
                  <span className="demo-in" style={{ '--at': typing ? typing.at : at } as CSSProperties}>
                    <Avatar avatar={mine ? YOU_AVATAR : OTHER_AVATAR} size={30} />
                  </span>
                  <p
                    className={`demo-in max-w-[82%] rounded-[1.25rem] px-[1.125rem] py-3 text-[1.0625rem] leading-snug ${
                      mine
                        ? 'demo-mine rounded-br-[0.4rem] bg-lagoon text-on-lagoon'
                        : 'demo-theirs rounded-bl-[0.4rem] border border-theirs-line bg-theirs'
                    }`}
                    style={{ '--at': at } as CSSProperties}
                  >
                    {line}
                  </p>
                  {typing && (
                    <span
                      className="demo-typing absolute bottom-0 left-[2.5rem] flex gap-1 rounded-[1.25rem] rounded-bl-[0.4rem] border border-theirs-line bg-theirs px-4 py-3.5"
                      style={{ '--at': typing.at, '--for': typing.for } as CSSProperties}
                    >
                      <span className="typing-dot h-1.5 w-1.5 rounded-full bg-slate" />
                      <span className="typing-dot h-1.5 w-1.5 rounded-full bg-slate" />
                      <span className="typing-dot h-1.5 w-1.5 rounded-full bg-slate" />
                    </span>
                  )}
                </div>
              );
            })}
          </div>
          <p className="sr-only">{demo.join(' ')}</p>
          <figcaption className="demo-in mt-6 text-sm text-slate" style={{ '--at': 5000 } as CSSProperties}>
            {t('demo.caption')}
          </figcaption>
        </figure>

        <div className="enter md:col-start-1 md:row-start-2 md:self-start" style={{ '--i': 4 } as CSSProperties}>
          <ul className="flex flex-wrap gap-x-6 gap-y-3 text-[0.95rem]">
            {trust.map((item, i) => (
              <li key={item} className="flex items-center gap-2">
                <Icon name={TRUST_ICONS[i]} size={18} className="text-lagoon" />
                {item}
              </li>
            ))}
          </ul>
          <Link
            href="/restore"
            className="tap-target mt-5 inline-flex min-h-9 items-center text-sm text-slate underline decoration-line underline-offset-4 transition-colors hover:text-ink hover:decoration-lagoon"
          >
            {t('haveKey')}
          </Link>
        </div>
      </section>

      {/* The three ways to talk: each column opens the chat entry screen with that mode chosen. */}
      <section aria-labelledby="modes" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <h2 id="modes" className="text-[2rem] leading-[1.1] text-balance sm:text-[2.75rem]">
          {t('modes.title')}
        </h2>
        <p className="mt-3 max-w-prose leading-relaxed text-slate">{t('modes.text')}</p>
        <div className="mt-8">
          <ModeCards linkPrefix="/talk?mode=" />
        </div>
      </section>

      {/* Volunteers: the course and quiz, as the second main path through the site (not shown to volunteers). */}
      <HideForVolunteers>
      <section aria-labelledby="volunteer" className="relative mx-auto max-w-6xl px-4 py-16 text-center sm:px-6 md:py-20">
        <h2 id="volunteer" className="relative mx-auto max-w-2xl text-[2rem] leading-[1.1] text-balance sm:text-[2.75rem]">
          {t('volunteer.title')}
        </h2>
        <p className="relative mx-auto mt-4 max-w-[56ch] text-[1.05rem] leading-relaxed text-slate">{t('volunteer.text')}</p>
        {/* The course in four steps, read left to right; the number is the order. */}
        <ol className="relative mx-auto mt-12 grid max-w-4xl grid-cols-2 gap-x-6 gap-y-8 text-left md:grid-cols-4">
          {volunteerSteps.map((step, i) => (
            <li key={step} className="border-t-2 border-line pt-4">
              <span className="numeral block text-[2rem] leading-none tabular-nums text-lagoon">{i + 1}</span>
              <span className="mt-1.5 block max-w-[18ch] font-medium leading-snug">{step}</span>
            </li>
          ))}
        </ol>
        <Link href="/volunteer" className="btn btn-quiet relative mt-12 h-12 px-7 text-[1.05rem]">
          {t('volunteer.cta')}
          <Icon name="arrowRight" size={19} />
        </Link>
      </section>
      </HideForVolunteers>

      {/* Safety, shown rather than told: a phone number stopped before it is sent. */}
      <section aria-labelledby="safety" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <h2 id="safety" className="text-[2rem] leading-[1.1] text-balance sm:text-[2.75rem]">
          {t('safety.title')}
        </h2>
        <div className="mt-10 grid items-start gap-12 md:grid-cols-[1fr_1.05fr] md:gap-16">
          <SafetyDemo
            label={t('safety.demo.label')}
            message={t('safety.demo.message')}
            blocked={tSafety('blocked.pii_blocked')}
            caption={t('safety.demo.caption')}
            replay={t('safety.demo.replay')}
          />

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
              <span key={a.shape} className={i % 2 === 1 ? 'translate-y-3' : ''}>
                <span className="bob block">
                  <Avatar size={60} avatar={a} />
                </span>
              </span>
            ))}
          </div>
          <div>
            <h2 className="text-[1.75rem] leading-[1.12] sm:text-[2.25rem]">{t('anon.title')}</h2>
            <p className="mt-4 max-w-[58ch] text-[1.05rem] leading-relaxed text-slate">{t('anon.text')}</p>
            <IdentityShuffle initialHandle="QuietFox4821" initialAvatar={YOU_AVATAR} sampleLabel={t('anon.sample')} anotherLabel={t('anon.another')} />
          </div>
        </div>
      </section>

      {/* Closing call to action. */}
      <section className="band-ink mt-16 px-4 py-20 text-center sm:px-6 md:py-28">
        <h2 className="relative mx-auto max-w-3xl text-[2rem] leading-[1.1] text-balance sm:text-[3rem]">{t('closing.title')}</h2>
        <p className="relative mx-auto mt-3 max-w-xl text-slate">
          {t.rich('closing.text', {
            link: (chunks) => (
              <Link href="/help" className="text-ink underline decoration-[1.5px] underline-offset-[3px] hover:decoration-slate sm:whitespace-nowrap">
                {chunks}
              </Link>
            ),
          })}
        </p>
        <div className="relative mt-7 flex justify-center">
          <StartButton />
        </div>
      </section>

      <Footer flush />
    </>
  );
}
