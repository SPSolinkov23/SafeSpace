'use client';

import { useId } from 'react';
import { useTranslations } from 'next-intl';

/** "Trained Volunteer" with the required tooltip, reachable by keyboard and screen readers. */
export function VolunteerBadge({ className = '' }: { className?: string }) {
  const t = useTranslations('badge');
  const tipId = useId();
  return (
    <span className={`group relative inline-flex ${className}`}>
      <span
        tabIndex={0}
        aria-describedby={tipId}
        className="inline-flex items-center gap-1.5 rounded-full bg-lagoon-soft px-2.5 py-0.5 text-sm font-medium text-lagoon-strong"
      >
        <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" fill="currentColor">
          <path d="M8 1.5 9.8 3l2.3-.2.6 2.3 2 1.2-.9 2.1.9 2.1-2 1.2-.6 2.3-2.3-.2L8 15.3l-1.8-1.5-2.3.2-.6-2.3-2-1.2.9-2.1-.9-2.1 2-1.2.6-2.3 2.3.2Zm-1 9.6 4.3-4.4-1-1L7 9l-1.4-1.4-1 1Z" />
        </svg>
        {t('label')}
      </span>
      <span
        id={tipId}
        role="tooltip"
        className="pointer-events-none absolute left-0 top-full z-20 mt-1.5 w-60 rounded-xl bg-ink px-3 py-2 text-sm leading-snug text-fog opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100"
      >
        {t('tooltip')}
      </span>
    </span>
  );
}
