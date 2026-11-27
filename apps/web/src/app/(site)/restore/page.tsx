'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { useErrorText } from '@/lib/use-error';
import { Icon } from '@/components/Icon';

/** Bring an anonymous identity to this device with its access key. */
export default function RestorePage() {
  const t = useTranslations('restore');
  const errorText = useErrorText();
  const router = useRouter();
  const { me, refresh } = useSession();
  const [key, setKey] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api('/auth/restore', { body: { accessKey: key } });
      const next = await refresh();
      router.push(next?.activeChatId ? `/chat/${next.activeChatId}` : '/talk');
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-12 sm:py-16">
      <span className="grid h-12 w-12 place-items-center rounded-2xl bg-lagoon-soft text-lagoon-strong">
        <Icon name="key" size={24} />
      </span>
      <h1 className="page-title mt-5">{t('title')}</h1>
      <p className="mt-3 leading-relaxed text-slate">{t('intro')}</p>
      {me && <p className="notice notice-warn mt-5 text-[0.95rem]">{t('replaces', { handle: me.profile.handle })}</p>}
      <form onSubmit={submit} className="mt-8 space-y-5">
        <div>
          <label htmlFor="key" className="label">
            {t('label')}
          </label>
          <input
            id="key"
            className="input text-lg font-semibold uppercase tracking-[0.08em]"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            placeholder="XXXX-XXXX-XXXX-XXXX"
            value={key}
            onChange={(e) => setKey(e.target.value)}
          />
        </div>
        {error && (
          <p role="alert" className="notice notice-urgent">
            {error}
          </p>
        )}
        <button type="submit" className="btn btn-primary w-full" disabled={busy || key.replace(/[^a-z0-9]/gi, '').length < 8}>
          {t('submit')}
        </button>
      </form>
      <p className="mt-8 text-center text-sm text-slate">
        {t.rich('noKey', {
          link: (chunks) => (
            <Link href="/start" className="link">
              {chunks}
            </Link>
          ),
        })}
      </p>
    </div>
  );
}
