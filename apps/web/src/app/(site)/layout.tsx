import type { ReactNode } from 'react';
import type { Viewport } from 'next';
import { getTranslations } from 'next-intl/server';
import { Providers } from '@/components/Providers';
import { Header } from '@/components/Header';
import { NoticeBar } from '@/components/NoticeBar';

// The public site is always warm paper (the world); the browser chrome matches it.
export const viewport: Viewport = { themeColor: '#f6f0eb' };

export default async function SiteLayout({ children }: { children: ReactNode }) {
  const t = await getTranslations('nav');
  return (
    <Providers>
      <div data-world="paper" className="min-h-dvh">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-full focus:bg-paper focus:px-4 focus:py-2">
          {t('skip')}
        </a>
        <Header />
        <NoticeBar />
        <main id="main">{children}</main>
      </div>
    </Providers>
  );
}
