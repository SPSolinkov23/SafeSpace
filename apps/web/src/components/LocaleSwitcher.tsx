'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { LOCALES } from '@safespace/shared';

/**
 * Language choice. `compact` (narrow headers) is a single button that switches
 * to the other language; otherwise every language is shown as a segment.
 */
export function LocaleSwitcher({ className = '', compact = false }: { className?: string; compact?: boolean }) {
  const locale = useLocale();
  const router = useRouter();
  const t = useTranslations('locale');

  const choose = (next: string) => {
    document.cookie = `NEXT_LOCALE=${next}; path=/; max-age=31536000; samesite=lax`;
    router.refresh();
  };

  if (compact) {
    const next = LOCALES.find((code) => code !== locale) ?? LOCALES[0];
    return (
      <button
        type="button"
        lang={next}
        onClick={() => choose(next)}
        aria-label={`${t('label')}: ${t(`name.${next}`)}`}
        className={`tap-target min-h-9 min-w-9 rounded-full px-2.5 text-sm font-medium text-slate ring-1 ring-line transition-colors hover:text-ink ${className}`}
      >
        {t(`short.${next}`)}
      </button>
    );
  }

  return (
    <div role="group" aria-label={t('label')} className={`flex items-center rounded-full p-0.5 ring-1 ring-line ${className}`}>
      {LOCALES.map((code) => (
        <button
          key={code}
          type="button"
          lang={code}
          aria-pressed={code === locale}
          onClick={() => choose(code)}
          className={`min-h-8 rounded-full px-2.5 text-sm font-medium transition-colors ${
            code === locale ? 'bg-clay text-ink' : 'text-slate hover:text-ink'
          }`}
        >
          {t(`short.${code}`)}
          <span className="sr-only"> ({t(`name.${code}`)})</span>
        </button>
      ))}
    </div>
  );
}
