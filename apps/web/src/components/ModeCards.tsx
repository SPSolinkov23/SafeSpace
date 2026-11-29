'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { MATCH_MODES, type MatchMode } from '@safespace/shared';
import { OTHER_AVATAR, YOU_AVATAR } from '@/lib/demo-avatars';
import { Avatar } from './Avatar';
import { Icon } from './Icon';

/**
 * Who talks to whom in each way of talking, drawn with the same two example
 * people as the home page: you (leaf) share → the other listens, the other
 * shares → you listen, or both directions at once.
 */
function Pairing({ mode }: { mode: MatchMode }) {
  const [from, to] = mode === 'listen' ? [OTHER_AVATAR, YOU_AVATAR] : [YOU_AVATAR, OTHER_AVATAR];
  return (
    <span aria-hidden="true" className="flex items-center gap-2">
      {/* Under the pointer the two people lean towards each other. */}
      <span className="lean-r">
        <Avatar avatar={from} size={40} />
      </span>
      <Icon name={mode === 'mutual' ? 'swap' : 'arrowRight'} size={18} className="text-slate" />
      <span className="lean-l">
        <Avatar avatar={to} size={40} />
      </span>
    </span>
  );
}

/**
 * The three ways to enter a chat, as separate cards:
 *   talk   – "I need to be heard"          ↔ listen
 *   listen – "I want to listen to someone"  ↔ talk
 *   mutual – "Free conversation"            ↔ mutual
 * With `onSelect` they are radio cards; with `linkPrefix` they are links
 * (`${linkPrefix}${mode}`). A string, not a function, so Server Components can use it.
 */
export function ModeCards({
  selected,
  onSelect,
  linkPrefix,
}: {
  selected?: MatchMode | null;
  onSelect?: (mode: MatchMode) => void;
  linkPrefix?: string;
}) {
  const t = useTranslations('talk.modes');

  const body = (m: MatchMode) => (
    <>
      {/* Who talks to whom. */}
      <span className="choice-pairing block">
        <Pairing mode={m} />
      </span>
      <span className="block text-lg font-semibold leading-snug">{t(`${m}.title`)}</span>
      <span className="mt-1.5 block leading-snug text-slate">{t(`${m}.text`)}</span>
      <span className="mt-4 block text-sm font-medium text-ink/85">{t(`${m}.match`)}</span>
    </>
  );

  if (linkPrefix) {
    return (
      <ul className="grid md:grid-cols-3 md:gap-x-10">
        {MATCH_MODES.map((m) => (
          <li key={m} className="rule-draw border-t border-line">
            {/* No panel: a hairline above each way (it fills with terracotta under the pointer), and the whole column is the link. */}
            <Link href={`${linkPrefix}${m}`} className="lift group flex h-full flex-col py-6 no-underline md:pb-2">
              {body(m)}
              {/* A visible action, so the column reads as a choice on touch screens too. */}
              <span className="mt-auto flex items-center gap-1.5 pt-5 font-semibold text-lagoon">
                <span className="link-draw-target">{t('choose')}</span>
                <Icon name="arrowRight" size={18} className="transition-transform duration-300 group-hover:translate-x-1" />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <fieldset>
      <legend className="sr-only">{t('legend')}</legend>
      <div className="grid gap-4 md:grid-cols-3">
        {MATCH_MODES.map((m) => (
          <label key={m} className="choice relative h-full flex-col gap-0 p-6">
            <input type="radio" name="mode" className="sr-only" checked={selected === m} onChange={() => onSelect?.(m)} />
            {body(m)}
            <span
              aria-hidden="true"
              className={`absolute right-5 top-5 grid h-5 w-5 place-items-center rounded-full border-2 ${
                selected === m ? 'border-lagoon bg-lagoon text-on-lagoon' : 'border-line'
              }`}
            >
              {selected === m && <Icon name="check" size={12} />}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
