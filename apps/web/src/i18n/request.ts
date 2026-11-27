import { cookies } from 'next/headers';
import { getRequestConfig } from 'next-intl/server';
import { DEFAULT_LOCALE, LOCALES, type Locale } from '@safespace/shared';

export const LOCALE_COOKIE = 'NEXT_LOCALE';

/**
 * Bulgarian by default; the visitor's choice is kept in a cookie.
 * To add a language: add it to LOCALES in packages/shared and create
 * messages/<code>.json with every key from messages/bg.json.
 */
export default getRequestConfig(async () => {
  const store = await cookies();
  const requested = store.get(LOCALE_COOKIE)?.value;
  const locale: Locale = (LOCALES as readonly string[]).includes(requested ?? '') ? (requested as Locale) : DEFAULT_LOCALE;
  return {
    locale,
    messages: (await import(`../../messages/${locale}.json`)).default,
    timeZone: 'Europe/Sofia',
  };
});
