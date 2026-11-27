'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import type { AgeBracket } from '@liberhack/shared';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { useErrorText } from '@/lib/use-error';
import { Turnstile, captchaEnabled } from '@/components/Turnstile';
import { Icon } from '@/components/Icon';

/** "Start talking": no account, just an age group. */
export default function StartPage() {
  const t = useTranslations('start');
  const errorText = useErrorText();
  const router = useRouter();
  const { me, loading, refresh } = useSession();
  const [ageBracket, setAgeBracket] = useState<AgeBracket | null>(null);
  const [accept, setAccept] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const onToken = useCallback((token: string | null) => setCaptchaToken(token), []);

  // Already have an identity on this device? Go straight on.
  useEffect(() => {
    if (!loading && me) router.replace(me.profile.setupDone ? '/talk' : '/profile');
  }, [loading, me, router]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!ageBracket) return setError(t('ageRequired'));
    setBusy(true);
    setError(null);
    try {
      await api('/auth/start', { body: { ageBracket, acceptTerms: accept, captchaToken } });
      await refresh();
      router.push('/profile');
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };

  if (loading || me) return null;

  return (
    <div className="mx-auto max-w-xl px-4 py-12 sm:py-16">
      <h1 className="page-title">{t('title')}</h1>
      <p className="mt-3 max-w-prose leading-relaxed text-slate">{t('intro')}</p>

      <ul className="mt-6 space-y-2 text-[0.95rem]">
        {(['eyeOff', 'clock', 'shield'] as const).map((icon, i) => (
          <li key={icon} className="flex items-center gap-3">
            <span className="grid h-8 w-8 place-items-center rounded-full bg-lagoon-soft text-lagoon-strong">
              <Icon name={icon} size={17} />
            </span>
            {(t.raw('promises') as string[])[i]}
          </li>
        ))}
      </ul>

      <form onSubmit={submit} className="mt-10 space-y-7">
        <fieldset>
          <legend className="text-lg font-semibold">{t('age')}</legend>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {(['under18', 'adult'] as const).map((value) => (
              <label key={value} className="choice items-center">
                <input
                  type="radio"
                  name="age"
                  value={value}
                  className="h-4 w-4 accent-[var(--lagoon)]"
                  checked={ageBracket === value}
                  onChange={() => setAgeBracket(value)}
                />
                <span>
                  <span className="block text-lg font-semibold">{t(`ageOptions.${value}`)}</span>
                  <span className="block text-sm text-slate">{t(`ageMeans.${value}`)}</span>
                </span>
              </label>
            ))}
          </div>
          <p className="hint mt-3">{t('ageHint')}</p>
        </fieldset>

        <label className="flex items-start gap-3">
          <input type="checkbox" className="mt-1 h-5 w-5 accent-[var(--lagoon)]" checked={accept} onChange={(e) => setAccept(e.target.checked)} />
          <span className="leading-relaxed">
            {t.rich('accept', {
              terms: (chunks) => (
                <Link href="/terms" target="_blank" className="link">
                  {chunks}
                </Link>
              ),
              privacy: (chunks) => (
                <Link href="/privacy" target="_blank" className="link">
                  {chunks}
                </Link>
              ),
            })}
          </span>
        </label>

        <Turnstile onToken={onToken} />

        {error && (
          <p role="alert" className="notice notice-urgent">
            {error}
          </p>
        )}

        <button
          type="submit"
          className="btn btn-primary h-12 w-full text-[1.05rem]"
          disabled={busy || !accept || !ageBracket || (captchaEnabled && !captchaToken)}
        >
          {busy ? t('starting') : t('submit')}
        </button>
      </form>

      <p className="mt-8 border-t border-line pt-6 text-center text-sm text-slate">
        {t.rich('restore', {
          link: (chunks) => (
            <Link href="/restore" className="link">
              {chunks}
            </Link>
          ),
        })}
      </p>
    </div>
  );
}
