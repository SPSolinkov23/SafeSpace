'use client';

import { useTranslations } from 'next-intl';
import { errorCode } from './api';

/** Turns any thrown API error into a translated sentence. */
export function useErrorText() {
  const t = useTranslations('errors');
  return (err: unknown) => {
    const code = errorCode(err);
    return t.has(code) ? t(code) : t('server_error');
  };
}
