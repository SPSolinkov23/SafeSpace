import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { HideForVolunteers } from './HideForVolunteers';

/**
 * The footer sits on the site's one dark brown band. `flush` drops the gap above it, for a page whose
 * last section is already on that band (the home page's closing call), so the two read as one.
 */
export async function Footer({ flush = false }: { flush?: boolean } = {}) {
  const t = await getTranslations('footer');
  const links = 'link-draw tap-target hover:text-ink';
  return (
    <footer className={`band-ink ${flush ? '' : 'mt-24'}`}>
      <div
        className={`mx-auto flex max-w-6xl flex-col gap-4 px-4 py-9 text-sm text-slate sm:flex-row sm:items-center sm:justify-between sm:px-6 ${
          flush ? 'border-t border-line-soft' : ''
        }`}
      >
        <p className="max-w-md">{t('note')}</p>
        <nav aria-label={t('label')} className="flex flex-wrap gap-x-5 gap-y-2">
          <Link href="/help" className={links}>
            {t('help')}
          </Link>
          <HideForVolunteers>
            <Link href="/volunteer" className={links}>
              {t('volunteer')}
            </Link>
          </HideForVolunteers>
          <Link href="/terms" className={links}>
            {t('terms')}
          </Link>
          <Link href="/privacy" className={links}>
            {t('privacy')}
          </Link>
        </nav>
      </div>
    </footer>
  );
}
