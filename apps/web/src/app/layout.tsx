import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale, getTranslations } from 'next-intl/server';
// Sofia Sans, by the Bulgarian studio Lettersoup, sets everything: wordmark, headlines and text.
// Its default Cyrillic uses Bulgarian letter shapes (д, л, ж, к…), so Bulgarian looks native.
// The italic is for the hero's second sentence. Self-hosted from npm: no request to Google from
// the build or from visitors' browsers.
import '@fontsource-variable/sofia-sans/wght.css';
import '@fontsource-variable/sofia-sans/wght-italic.css';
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
