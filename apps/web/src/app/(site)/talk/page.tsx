'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import type { MatchMode, QueueStatus, VolunteerState } from '@liberhack/shared';
import { useRequireUser, useSession } from '@/lib/session';
import { getSocket } from '@/lib/socket';
import { CrisisBanner } from '@/components/CrisisBanner';
import { Icon, type IconName } from '@/components/Icon';

const MODES: MatchMode[] = ['random', 'topic', 'volunteer'];
const MODE_ICONS: Record<MatchMode, IconName> = { random: 'users', topic: 'sparkle', volunteer: 'shield' };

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
  const t = useTranslations('talk');
  const format = useFormatter();
  const { me, ready } = useRequireUser();
  const { refresh } = useSession();
  const [mode, setMode] = useState<MatchMode>('random');
  const [status, setStatus] = useState<QueueStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const elapsed = useElapsed(status?.waitingSince ?? null);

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

  if (!ready || !me) return null;

  const start = () => {
    setError(null);
    getSocket().emit('queue:join', { mode }, (res) => {
      if (res.ok) setStatus(res.status);
      else {
        setError(t(`errors.${res.error}`));
        if (res.error === 'already_in_chat') void refresh();
      }
    });
  };

  const stop = () => {
    getSocket().emit('queue:leave', () => setStatus(null));
  };

  if (me.account.status === 'suspended') {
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

  if (me.activeChatId) {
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

  const volunteerMode = status?.mode === 'volunteer';
  const noVolunteers = volunteerMode && (status?.volunteersOnline === 0 || elapsed > 60);

  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      {me.volunteer && (me.volunteer.status === 'active' || me.volunteer.status === 'probation') && !status && (
        <VolunteerPanel state={me.volunteer} />
      )}

      {!status ? (
        <>
          <h1 className="page-title">{t('title')}</h1>
          <fieldset className="mt-8">
            <legend className="sr-only">{t('title')}</legend>
            <div className="space-y-3">
              {MODES.map((m) => (
                <label key={m} className="choice items-start">
                  <input type="radio" name="mode" className="sr-only" checked={mode === m} onChange={() => setMode(m)} />
                  <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${mode === m ? 'bg-lagoon text-on-lagoon' : 'bg-fog text-slate'}`}>
                    <Icon name={MODE_ICONS[m]} size={22} />
                  </span>
                  <span className="flex-1">
                    <span className="block text-lg font-semibold">{t(`modes.${m}.title`)}</span>
                    <span className="mt-0.5 block leading-snug text-slate">{t(`modes.${m}.text`)}</span>
                  </span>
                  <span
                    aria-hidden="true"
                    className={`mt-1 grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 ${mode === m ? 'border-lagoon bg-lagoon text-on-lagoon' : 'border-line'}`}
                  >
                    {mode === m && <Icon name="check" size={12} />}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          {error && (
            <p role="alert" className="notice notice-warn mt-6">
              {error}{' '}
              {error === t('errors.profile_incomplete') && (
                <Link href="/profile" className="link">
                  {t('editProfile')}
                </Link>
              )}
            </p>
          )}
          <button type="button" onClick={start} className="btn btn-primary mt-8 h-12 w-full px-7 text-[1.05rem] sm:w-auto">
            <Icon name="chat" size={19} />
            {t('start')}
          </button>
          <p className="mt-6 flex max-w-prose gap-2.5 text-sm leading-relaxed text-slate">
            <Icon name="eyeOff" size={18} className="mt-0.5" />
            {t('reminder')}
          </p>
        </>
      ) : (
        <div aria-live="polite" className="text-center">
          <div className="relative mx-auto grid h-56 w-56 place-items-center" aria-hidden="true">
            <span className="breathe absolute inset-0 rounded-full bg-lagoon-soft" />
            <span className="breathe absolute inset-8 rounded-full bg-lagoon/20" style={{ animationDelay: '-0.4s' }} />
            <span className="relative grid place-items-center text-sm font-medium text-lagoon-strong">
              <span className="breathe-in col-start-1 row-start-1">{t('breatheIn')}</span>
              <span className="breathe-out col-start-1 row-start-1">{t('breatheOut')}</span>
            </span>
          </div>
          <h1 className="page-title mt-6">{t(volunteerMode ? 'waitingVolunteer' : 'waiting')}</h1>
          <p className="mt-3 text-lg tabular-nums text-slate">{t('elapsed', { time: formatDuration(elapsed) })}</p>
          {volunteerMode && status.position !== null && <p className="mt-1 text-slate">{t('position', { position: status.position })}</p>}
          {volunteerMode && status.volunteersOnline !== null && (
            <p className="mt-1 text-slate">{t('volunteersOnline', { count: status.volunteersOnline })}</p>
          )}
          {status.widened && <p className="notice notice-calm mx-auto mt-5 max-w-md text-left">{t('widened')}</p>}
          {noVolunteers && (
            <div className="mt-6 text-left">
              <CrisisBanner audience="waiting" />
            </div>
          )}
          <button type="button" onClick={stop} className="btn btn-quiet mt-8">
            {t('stop')}
          </button>
          <p className="mx-auto mt-6 max-w-sm text-sm leading-relaxed text-slate">{t('waitTip')}</p>
        </div>
      )}
    </div>
  );
}

function VolunteerPanel({ state }: { state: VolunteerState }) {
  const t = useTranslations('talk.volunteer');
  const { refresh } = useSession();
  const [available, setAvailable] = useState(state.available);
  const [error, setError] = useState<string | null>(null);
  const capReached = state.usedMinutesToday >= state.dailyCapMinutes;

  useEffect(() => setAvailable(state.available), [state.available]);

  const toggle = (next: boolean) => {
    setError(null);
    getSocket().emit('volunteer:availability', { available: next }, (res) => {
      if (res.ok) {
        setAvailable(res.state.available);
        void refresh();
      } else setError(t(`errors.${res.error === 'volunteer_cap_reached' ? 'cap' : 'generic'}`));
    });
  };

  return (
    <section aria-labelledby="vol-title" className="surface mb-10 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 id="vol-title" className="text-lg font-semibold">
            {t('title')}
          </h2>
          <p className="mt-1 text-sm text-slate">
            {t('usage', { used: state.usedMinutesToday, cap: state.dailyCapMinutes })}
            {state.status === 'probation' && <> {t('probation', { count: state.probationRemaining })}</>}
          </p>
        </div>
        <label className="flex cursor-pointer items-center gap-3">
          <span className="font-medium">{t('available')}</span>
          <button
            type="button"
            role="switch"
            aria-checked={available}
            disabled={capReached && !available}
            onClick={() => toggle(!available)}
            className={`relative h-8 w-14 rounded-full transition-colors disabled:opacity-50 ${available ? 'bg-lagoon' : 'bg-line'}`}
          >
            <span className={`absolute top-1 h-6 w-6 rounded-full bg-paper shadow transition-[left] ${available ? 'left-7' : 'left-1'}`} />
          </button>
        </label>
      </div>
      {available && <p className="notice notice-calm mt-4">{t('waiting')}</p>}
      {capReached && <p className="notice notice-warn mt-4">{t('capReached')}</p>}
      {error && (
        <p role="alert" className="notice notice-warn mt-4">
          {error}
        </p>
      )}
    </section>
  );
}
