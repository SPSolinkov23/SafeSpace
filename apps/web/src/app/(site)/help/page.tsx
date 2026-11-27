import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { getHelplines } from '@safespace/shared';
import { HelplineList } from '@/components/Helplines';
import { Footer } from '@/components/Footer';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('help');
  return { title: t('title') };
}

export default async function HelpPage() {
  const t = await getTranslations('help');
  const { emergency } = getHelplines(process.env.NEXT_PUBLIC_HELPLINE_COUNTRY);
  return (
    <>
      <div className="mx-auto max-w-2xl px-4 py-12">
        <h1 className="page-title">{t('title')}</h1>

        <section className="notice notice-urgent mt-8 flex flex-wrap items-center justify-between gap-4 p-6">
          <p className="max-w-sm text-lg leading-snug">{t('emergency')}</p>
          <a href={`tel:${emergency}`} className="text-5xl font-bold tabular-nums tracking-tight text-ember">
            {emergency}
          </a>
        </section>

        <section aria-labelledby="lines" className="mt-12">
          <h2 id="lines" className="text-xl font-semibold">
            {t('linesTitle')}
          </h2>
          <div className="surface mt-4 p-5 sm:p-6">
            <HelplineList />
          </div>
          <p className="hint mt-3">{t('placeholderNote')}</p>
        </section>

        <section className="mt-12 space-y-3 leading-relaxed">
          <h2 className="text-xl font-semibold">{t('otherTitle')}</h2>
          {(t.raw('other') as string[]).map((p) => (
            <p key={p} className="max-w-prose text-slate">
              {p}
            </p>
          ))}
        </section>
      </div>
      <Footer />
    </>
  );
}
