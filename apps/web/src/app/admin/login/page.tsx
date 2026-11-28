'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { api } from '@/lib/api';
import { useErrorText } from '@/lib/use-error';
import { Icon } from '@/components/Icon';
import { LocaleSwitcher } from '@/components/LocaleSwitcher';
import { LogoMark, LogoWordmark } from '@/components/Logo';

const CODE_LENGTH = 6;

/**
 * Moderator sign-in: a deep brand panel (what this place is for) beside a
 * quiet, precise form. Password + six-digit authenticator code.
 */
export default function AdminLoginPage() {
  const t = useTranslations('admin.login');
  const tAdmin = useTranslations('admin');
  const tBrand = useTranslations('brand');
  const errorText = useErrorText();
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api('/admin/login', { body: { username, password, code } });
      router.replace('/admin');
    } catch (err) {
      setError(errorText(err));
      setCode('');
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-dvh bg-fog lg:grid-cols-[1.05fr_1fr]">
      {/* Brand panel: always dark, with the logo in its on-dark colours. */}
      <aside className="relative hidden overflow-hidden bg-[#0f2826] p-12 text-[#e6f1ee] lg:flex lg:flex-col lg:justify-between xl:p-16">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(55% 45% at 20% 15%, rgba(91,189,179,0.22), transparent 70%), radial-gradient(50% 40% at 90% 95%, rgba(212,162,76,0.12), transparent 70%)',
          }}
        />
        <div className="relative flex items-center gap-3 text-2xl">
          <LogoMark size={40} onDark />
          <LogoWordmark name={tBrand('name')} onDark />
          <span className="ml-1 border-l border-white/15 pl-4 text-base font-medium text-[#e6f1ee]/70">{tAdmin('nav.label')}</span>
        </div>

        <div className="relative max-w-[30rem]">
          <h2 className="text-[clamp(2rem,1.2rem+2vw,2.9rem)] font-semibold leading-[1.1] tracking-[-0.025em] text-balance">{t('panelTitle')}</h2>
          <p className="mt-5 text-lg leading-relaxed text-[#e6f1ee]/70">{t('panelText')}</p>
        </div>

        <ul className="relative space-y-3 text-[0.95rem] text-[#e6f1ee]/80">
          <li className="flex items-center gap-3">
            <span className="grid h-8 w-8 place-items-center rounded-full bg-white/8 text-[#9fd8cc]">
              <Icon name="shield" size={17} />
            </span>
            {t('factCode')}
          </li>
          <li className="flex items-center gap-3">
            <span className="grid h-8 w-8 place-items-center rounded-full bg-white/8 text-[#9fd8cc]">
              <Icon name="lock" size={17} />
            </span>
            {t('factAudit')}
          </li>
        </ul>
      </aside>

      {/* The form */}
      <main className="flex flex-col px-5 py-6 sm:px-10">
        <div className="flex items-center justify-between">
          <Link href="/" className="inline-flex items-center gap-2 rounded-full text-sm text-slate hover:text-ink">
            <Icon name="arrowLeft" size={16} />
            {t('backToSite')}
          </Link>
          <LocaleSwitcher />
        </div>

        <div className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-[24rem]">
            <div className="mb-8 flex items-center gap-2.5 text-xl lg:hidden">
              <LogoMark size={34} />
              <LogoWordmark name={tBrand('name')} />
            </div>

            <h1 className="text-[2rem] font-semibold leading-tight tracking-[-0.02em]">{t('title')}</h1>
            <p className="mt-2 leading-relaxed text-slate">{t('intro')}</p>

            <form onSubmit={submit} className="mt-9 space-y-5">
              <div>
                <label htmlFor="u" className="label">
                  {t('username')}
                </label>
                <input id="u" className="input h-12" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} required />
              </div>

              <div>
                <label htmlFor="p" className="label">
                  {t('password')}
                </label>
                <div className="relative">
                  <input
                    id="p"
                    type={showPassword ? 'text' : 'password'}
                    className="input h-12 pr-12"
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? t('hidePassword') : t('showPassword')}
                    aria-pressed={showPassword}
                    className="absolute right-1.5 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full text-slate hover:bg-fog hover:text-ink"
                  >
                    <Icon name={showPassword ? 'eyeOff' : 'eye'} size={19} />
                  </button>
                </div>
              </div>

              {/* One real input (so paste and one-time-code autofill work) drawn as six boxes. */}
              <div>
                <label htmlFor="c" className="label">
                  {t('code')}
                </label>
                <div className="group relative">
                  <div aria-hidden="true" className="grid grid-cols-6 gap-2">
                    {Array.from({ length: CODE_LENGTH }, (_, i) => {
                      const active = i === Math.min(code.length, CODE_LENGTH - 1);
                      return (
                        <span
                          key={i}
                          className={`grid h-14 place-items-center rounded-xl border-[1.5px] bg-paper text-xl font-semibold tabular-nums transition-[border-color,box-shadow] ${
                            active ? 'group-focus-within:border-lagoon group-focus-within:shadow-[0_0_0_3px_var(--lagoon-soft)]' : ''
                          } ${code[i] ? 'border-slate/50' : 'border-line'}`}
                        >
                          {code[i] ?? ''}
                        </span>
                      );
                    })}
                  </div>
                  <input
                    id="c"
                    className="absolute inset-0 h-full w-full cursor-text opacity-0"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={CODE_LENGTH}
                    pattern="[0-9]{6}"
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, CODE_LENGTH))}
                    aria-describedby="c-hint"
                    required
                  />
                </div>
                <span id="c-hint" className="hint">
                  {t('codeHint')}
                </span>
              </div>

              {error && (
                <p role="alert" className="notice notice-urgent">
                  {error}
                </p>
              )}

              <button type="submit" className="btn btn-primary h-12 w-full text-[1.02rem]" disabled={busy || code.length !== CODE_LENGTH}>
                <Icon name="lock" size={17} />
                {t('submit')}
              </button>
            </form>
          </div>
        </div>
      </main>
    </div>
  );
}
