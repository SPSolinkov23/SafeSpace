'use client';

import Link from 'next/link';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useFormatter, useTranslations } from 'next-intl';
import { MATCH_MODES, type MatchMode, type QueueJoinResult, type QueueStatus } from '@safespace/shared';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { getSocket } from '@/lib/socket';
import { useErrorText } from '@/lib/use-error';
import { Turnstile, captchaEnabled } from '@/components/Turnstile';
import { ModeCards } from '@/components/ModeCards';
import { Icon } from '@/components/Icon';

function useElapsed(since: string | null) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!since) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [since]);
  if (!since) return 0;
  return Math.max(0, Math.floor((now - new Date(since).getTime()) / 1000));
}

function formatDuration(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export default function TalkPage() {
  return (
    <Suspense>
      <Talk />
    </Suspense>
  );
}

/**
 * The entry screen: choose one of three ways to talk. No account and no age
 * group: a newcomer only accepts the terms here and goes straight to waiting.
 * States: choose → waiting (with cancel) → match:found takes you to the chat.
 */
function Talk() {
  const t = useTranslations('talk');
  const format = useFormatter();
  const errorText = useErrorText();
  const params = useSearchParams();
  const { me, loading, refresh } = useSession();
  const preset = params.get('mode');
  const [mode, setMode] = useState<MatchMode | null>(MATCH_MODES.includes(preset as MatchMode) ? (preset as MatchMode) : null);
  const [status, setStatus] = useState<QueueStatus | null>(null);
  const [accept, setAccept] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const elapsed = useElapsed(status?.waitingSince ?? null);
  const onToken = useCallback((token: string | null) => setCaptchaToken(token), []);

  useEffect(() => {
    const s = getSocket();
    const onStatus = (next: QueueStatus) => setStatus(next);
    const onLeft = () => setStatus(null);
    s.on('queue:status', onStatus);
    s.on('queue:left', onLeft);
    return () => {
      s.off('queue:status', onStatus);
      s.off('queue:left', onLeft);
      // Leaving this page means you're no longer looking.
      s.emit('queue:leave');
    };
  }, []);

  if (loading) return null;

  const join = (chosen: MatchMode) =>
    new Promise<void>((resolve) => {
      getSocket().emit('queue:join', { mode: chosen }, (res: QueueJoinResult) => {
        if (res.ok) setStatus(res.status);
        else {
          setError(t(`errors.${res.error}`));
          if (res.error === 'already_in_chat') void refresh();
        }
        resolve();
      });
    });

  const start = async () => {
    if (!mode) return setError(t('chooseFirst'));
    setError(null);
    setBusy(true);
    try {
      if (!me) {
        // First visit: create the anonymous identity, then the socket connects with it.
        await api('/auth/start', { body: { acceptTerms: accept, captchaToken } });
        await refresh();
      }
      await join(mode);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const stop = () => getSocket().emit('queue:leave', () => setStatus(null));

  if (me?.account.status === 'suspended') {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12">
        <h1 className="page-title">{t('suspendedTitle')}</h1>
        <p className="notice notice-warn mt-6">
          {t('suspended', {
            until: me.account.suspendedUntil ? format.dateTime(new Date(me.account.suspendedUntil), { dateStyle: 'medium', timeStyle: 'short' }) : '',
          })}
        </p>
      </div>
    );
  }

  if (me?.activeChatId) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12">
        <h1 className="page-title">{t('inChatTitle')}</h1>
        <p className="mt-3 text-slate">{t('inChatText')}</p>
        <Link href={`/chat/${me.activeChatId}`} className="btn btn-primary mt-6">
          {t('backToChat')}
        </Link>
      </div>
    );
  }

  /* ── Waiting for the other person ─────────────────────────────────────── */
  if (status) {
    return (
      <div className="mx-auto flex min-h-[calc(100dvh-3.5rem)] max-w-xl flex-col items-center justify-center px-4 py-12 text-center">
        {/* The centrepiece: a slow breathing guide (4 s in, 4 s out) to follow while waiting. */}
        <div className="relative grid h-64 w-64 place-items-center sm:h-72 sm:w-72" aria-hidden="true">
          <span className="breathe absolute inset-0 rounded-full bg-lagoon-soft" />
          <span className="breathe absolute inset-10 rounded-full bg-lagoon/20" style={{ animationDelay: '-0.4s' }} />
          <span className="relative grid place-items-center text-lg font-medium text-lagoon-strong">
            <span className="breathe-in col-start-1 row-start-1">{t('breatheIn')}</span>
            <span className="breathe-out col-start-1 row-start-1">{t('breatheOut')}</span>
          </span>
        </div>

        <h1 className="page-title mt-10 text-balance">{t(`waiting.${status.mode}`)}</h1>
        <p className="mt-3 text-lg tabular-nums text-slate">{t('elapsed', { time: formatDuration(elapsed) })}</p>
        {/* Announced when it changes; the ticking timer is deliberately not a live region. */}
        <p aria-live="polite" className="mt-1 max-w-[42ch] leading-relaxed text-slate">
          {t(`partnersWaiting.${status.mode}`, { count: status.partnersWaiting })}
        </p>

        {status.mode === 'talk' && elapsed > 90 && (
          <p className="notice notice-calm mt-6 max-w-md">
            {t.rich('longWait', {
              link: (chunks) => (
                <Link href="/help" className="link">
                  {chunks}
                </Link>
              ),
            })}
          </p>
        )}

        <button type="button" onClick={stop} className="btn btn-quiet mt-10">
          {t('stop')}
        </button>
        <p className="mt-5 max-w-[40ch] text-sm leading-relaxed text-slate">{t('waitTip')}</p>
      </div>
    );
  }

  /* ── Choose how you want to talk ──────────────────────────────────────── */
  return (
    <div className="mx-auto max-w-4xl px-4 py-12">
      <h1 className="page-title">{t('title')}</h1>
      <p className="mt-3 max-w-prose leading-relaxed text-slate">{t('intro')}</p>

      <div className="mt-8">
        <ModeCards selected={mode} onSelect={setMode} />
      </div>

      {!me && (
        <div className="mt-8 space-y-5">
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
        </div>
      )}

      {error && (
        <p role="alert" className="notice notice-warn mt-6">
          {error}
        </p>
      )}

      <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
        <button
          type="button"
          onClick={start}
          className="btn btn-primary h-12 w-full px-7 text-[1.05rem] sm:w-auto"
          disabled={busy || !mode || (!me && (!accept || (captchaEnabled && !captchaToken)))}
        >
          <Icon name="chat" size={19} />
          {mode ? t(`start.${mode}`) : t('startGeneric')}
        </button>
        {!me && (
          <Link href="/restore" className="tap-target inline-flex min-h-9 items-center text-sm text-slate underline decoration-line underline-offset-4 hover:text-ink">
            {t('haveKey')}
          </Link>
        )}
      </div>
      <p className="mt-6 flex max-w-prose gap-2.5 text-sm leading-relaxed text-slate">
        <Icon name="eyeOff" size={18} className="mt-0.5" />
        {t('reminder')}
      </p>
    </div>
  );
}
