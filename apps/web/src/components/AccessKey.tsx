'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { useErrorText } from '@/lib/use-error';
import { Icon } from './Icon';

/**
 * Optional access key: the only way to bring this anonymous identity to
 * another device (or back after clearing the browser). Shown once.
 */
export function AccessKeyPanel({ hasKey, compact = false }: { hasKey: boolean; compact?: boolean }) {
  const t = useTranslations('accessKey');
  const errorText = useErrorText();
  const { refresh } = useSession();
  const [key, setKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const create = async () => {
    if (hasKey && !window.confirm(t('replaceConfirm'))) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ accessKey: string }>('/me/access-key', { method: 'POST' });
      setKey(res.accessKey);
      setCopied(false);
      await refresh();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    if (!key) return;
    try {
      await navigator.clipboard.writeText(key);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div>
      {!compact && <p className="max-w-prose leading-relaxed text-slate">{hasKey ? t('hasKey') : t('intro')}</p>}
      {key ? (
        <div className="mt-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-fog p-4">
            <code className="select-all text-xl font-semibold tracking-[0.08em] tabular-nums sm:text-2xl">{key}</code>
            <button type="button" className="btn btn-quiet btn-small" onClick={copy}>
              <Icon name={copied ? 'check' : 'copy'} size={16} />
              {copied ? t('copied') : t('copy')}
            </button>
          </div>
          <p className="notice notice-warn mt-3 text-[0.95rem]">{t('showOnce')}</p>
        </div>
      ) : (
        <button type="button" className="btn btn-quiet mt-4" onClick={create} disabled={busy}>
          <Icon name="key" size={18} />
          {hasKey ? t('replace') : t('create')}
        </button>
      )}
      {error && (
        <p role="alert" className="notice notice-urgent mt-3">
          {error}
        </p>
      )}
    </div>
  );
}
