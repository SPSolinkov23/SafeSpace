import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale, getTranslations } from 'next-intl/server';
// Onest (drawn Cyrillic-first, so Bulgarian looks native), self-hosted from npm:
// no request to Google from the build or from visitors' browsers.
import '@fontsource-variable/onest';
// Nunito (rounded, with Cyrillic) sets the logo wordmark (docs/brand/logo-sheet.png) and the
// public site's headlines, so they match; the italic is for the hero's second sentence. Self-hosted.
import '@fontsource-variable/nunito/wght.css';
import '@fontsource-variable/nunito/wght-italic.css';
import './globals.css';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('meta');
  return {
    title: { default: t('title'), template: `%s – ${t('brand')}` },
    description: t('description'),
    referrer: 'no-referrer',
    formatDetection: { telephone: false, email: false, address: false },
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f6f0eb' },
    { media: '(prefers-color-scheme: dark)', color: '#241b17' },
  ],
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const locale = await getLocale();
  return (
    <html lang={locale}>
      <body className="antialiased">
        <NextIntlClientProvider>{children}</NextIntlClientProvider>
      </body>
    </html>
  );
}
