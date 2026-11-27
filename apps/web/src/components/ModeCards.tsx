'use client';

import { useTranslations } from 'next-intl';
import { MATCH_MODES, type MatchMode } from '@safespace/shared';
import { Icon, type IconName } from './Icon';

const ICONS: Record<MatchMode, IconName> = { talk: 'chat', listen: 'heart', mutual: 'users' };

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

  const body = (m: MatchMode, active: boolean) => (
    <>
      <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl ${active ? 'bg-lagoon text-on-lagoon' : 'bg-lagoon-soft text-lagoon-strong'}`}>
        <Icon name={ICONS[m]} size={24} />
      </span>
      <span className="mt-4 block text-lg font-semibold leading-snug">{t(`${m}.title`)}</span>
      <span className="mt-1.5 block leading-snug text-slate">{t(`${m}.text`)}</span>
      <span className="mt-4 block text-sm font-medium text-lagoon-strong">{t(`${m}.match`)}</span>
    </>
  );

  if (linkPrefix) {
    return (
      <ul className="grid gap-4 md:grid-cols-3">
        {MATCH_MODES.map((m) => (
          <li key={m}>
            <a href={`${linkPrefix}${m}`} className="choice h-full flex-col gap-0 p-6 no-underline">
              {body(m, false)}
            </a>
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
            {body(m, selected === m)}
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
