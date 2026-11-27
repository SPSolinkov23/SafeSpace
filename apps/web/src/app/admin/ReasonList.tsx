'use client';

import { useTranslations } from 'next-intl';

/** Reason codes such as "auto.offPlatform" or "report.harassment", translated. */
export function useReasonText() {
  const t = useTranslations('admin.reasons');
  return (code: string) => (t.has(code) ? t(code) : code);
}

/** Priority as a coloured pill: minors (≥1000) red, volunteers (≥500) amber, else neutral. */
export function PriorityPill({ priority }: { priority: number }) {
  const tone = priority >= 1000 ? 'bg-ember text-paper' : priority >= 500 ? 'bg-sun-soft text-sun-ink' : 'bg-fog text-ink';
  return <span className={`inline-flex min-w-12 justify-center rounded-full px-2.5 py-1 text-sm font-semibold tabular-nums ${tone}`}>{priority}</span>;
}

export function Flags({ involvesMinor, againstVolunteer, kind }: { involvesMinor: boolean; againstVolunteer: boolean; kind?: string }) {
  const t = useTranslations('admin.flags');
  if (!involvesMinor && !againstVolunteer && kind !== 'probation') return null;
  return (
    <span className="flex flex-wrap gap-1.5">
      {involvesMinor && <span className="rounded-full bg-ember-soft px-2 py-0.5 text-xs font-semibold text-ember">{t('minor')}</span>}
      {againstVolunteer && <span className="rounded-full bg-sun-soft px-2 py-0.5 text-xs font-semibold text-sun-ink">{t('volunteer')}</span>}
      {kind === 'probation' && <span className="rounded-full bg-lagoon-soft px-2 py-0.5 text-xs font-semibold text-lagoon-strong">{t('probation')}</span>}
    </span>
  );
}
