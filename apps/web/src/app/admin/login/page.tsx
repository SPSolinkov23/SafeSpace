'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { api } from '@/lib/api';
import { useErrorText } from '@/lib/use-error';

export default function AdminLoginPage() {
  const t = useTranslations('admin.login');
  const errorText = useErrorText();
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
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
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-sm py-10">
      <h1 className="page-title">{t('title')}</h1>
      <p className="mt-2 text-slate">{t('intro')}</p>
      <form onSubmit={submit} className="mt-8 space-y-5">
        <div>
          <label htmlFor="u" className="label">
            {t('username')}
          </label>
          <input id="u" className="input" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} required />
        </div>
        <div>
          <label htmlFor="p" className="label">
            {t('password')}
          </label>
          <input id="p" type="password" className="input" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </div>
        <div>
          <label htmlFor="c" className="label">
            {t('code')}
          </label>
          <input
            id="c"
            className="input tabular-nums tracking-[0.3em]"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            pattern="[0-9]{6}"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
            required
          />
          <span className="hint">{t('codeHint')}</span>
        </div>
        {error && (
          <p role="alert" className="notice notice-urgent">
            {error}
          </p>
        )}
        <button type="submit" className="btn btn-primary w-full" disabled={busy || code.length !== 6}>
          {t('submit')}
        </button>
      </form>
    </div>
  );
}
