import { getTranslations } from 'next-intl/server';
import { Footer } from './Footer';

interface Section {
  title: string;
  paragraphs?: string[];
  items?: string[];
}

/** Terms / privacy: text lives in messages/*.json under legal.<doc>. */
export async function LegalDocument({ doc }: { doc: 'terms' | 'privacy' }) {
  const t = await getTranslations('legal');
  const sections = t.raw(`${doc}.sections`) as Section[];
  return (
    <>
      <article className="mx-auto max-w-3xl px-4 py-12">
        <p role="note" className="notice notice-warn">
          <strong>{t('draftTitle')}</strong> {t('draftText')}
        </p>
        <h1 className="page-title mt-8">{t(`${doc}.title`)}</h1>
        <p className="mt-2 text-sm text-slate">{t('version')}</p>
        <div className="prose-calm mt-4">
          {sections.map((s) => (
            <section key={s.title}>
              <h2>{s.title}</h2>
              {s.paragraphs?.map((p) => <p key={p}>{p}</p>)}
              {s.items && (
                <ul className="mt-3">
                  {s.items.map((i) => (
                    <li key={i}>{i}</li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
      </article>
      <Footer />
    </>
  );
}
