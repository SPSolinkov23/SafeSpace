import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { HideForVolunteers } from './HideForVolunteers';

export async function Footer() {
  const t = await getTranslations('footer');
  return (
    <footer className="mt-24 border-t border-line">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-sm text-slate sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p className="max-w-md">{t('note')}</p>
        <nav aria-label={t('label')} className="flex flex-wrap gap-x-5 gap-y-2">
          <Link href="/help" className="hover:text-ink">
            {t('help')}
          </Link>
          <HideForVolunteers>
            <Link href="/volunteer" className="hover:text-ink">
              {t('volunteer')}
            </Link>
          </HideForVolunteers>
          <Link href="/terms" className="hover:text-ink">
            {t('terms')}
          </Link>
          <Link href="/privacy" className="hover:text-ink">
            {t('privacy')}
          </Link>
        </nav>
      </div>
    </footer>
  );
}
