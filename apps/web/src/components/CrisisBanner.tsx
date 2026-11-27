'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { HelplineList, emergencyNumber } from './Helplines';

/**
 * Shown when a message suggests self-harm or danger: to the writer ("self")
 * and to the other person ("partner"), with a note on responding supportively.
 */
export function CrisisBanner({ audience, onHide }: { audience: 'self' | 'partner' | 'waiting'; onHide?: () => void }) {
  const t = useTranslations('crisis');
  const number = emergencyNumber();
  return (
    <section role="alert" aria-live="assertive" className="notice notice-urgent">
      <div className="flex items-start justify-between gap-4">
        <h2 className="font-semibold text-ember">{t(`${audience}.title`)}</h2>
        {onHide && (
          <button type="button" onClick={onHide} className="shrink-0 text-sm text-slate underline underline-offset-2">
            {t('hide')}
          </button>
        )}
      </div>
      <p className="mt-1 max-w-prose">{t(`${audience}.text`, { number })}</p>
      {audience === 'partner' && (
        <ul className="mt-2 list-disc space-y-0.5 pl-5 text-[0.95rem]">
          {(t.raw('partner.tips') as string[]).map((tip) => (
            <li key={tip}>{tip}</li>
          ))}
        </ul>
      )}
      <div className="mt-3 rounded-xl bg-paper/70 p-3">
        <HelplineList compact />
      </div>
      <Link href="/help" target="_blank" className="link mt-2 inline-block text-sm">
        {t('allLines')}
      </Link>
    </section>
  );
}
