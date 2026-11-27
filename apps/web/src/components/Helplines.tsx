'use client';

import { useTranslations } from 'next-intl';
import { getHelplines } from '@safespace/shared';

const COUNTRY = process.env.NEXT_PUBLIC_HELPLINE_COUNTRY || 'BG';

/**
 * Helpline list from packages/shared/src/helplines.ts. Lines without a
 * verified number are shown as clearly marked placeholders.
 */
export function HelplineList({ compact = false }: { compact?: boolean }) {
  const t = useTranslations('helplines');
  const { lines } = getHelplines(COUNTRY);
  return (
    <ul className={compact ? 'space-y-2' : 'divide-y divide-line'}>
      {lines.map((line) => {
        const placeholder = !line.phone || !line.verified;
        return (
          <li key={line.id} className={compact ? '' : 'py-4 first:pt-0 last:pb-0'}>
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <div className="min-w-0">
                <p className="font-semibold">{t(`lines.${line.id}.name`)}</p>
                {!compact && <p className="mt-0.5 text-slate">{t(`lines.${line.id}.description`)}</p>}
                {!compact && (
                  <p className="mt-1 text-sm text-slate">
                    {t(`audience.${line.audience}`)}
                    {line.hours ? `, ${line.hours}` : ''}
                  </p>
                )}
              </div>
              {placeholder ? (
                <span className="text-sm italic text-slate">{t('placeholder')}</span>
              ) : (
                <a href={`tel:${line.phone}`} className="text-xl font-semibold tabular-nums text-ember underline-offset-4 hover:underline">
                  {line.phone}
                </a>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function emergencyNumber(): string {
  return getHelplines(COUNTRY).emergency;
}
