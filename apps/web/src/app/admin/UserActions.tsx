'use client';

import { useState } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { api } from '@/lib/api';
import { useErrorText } from '@/lib/use-error';
import { Avatar } from '@/components/Avatar';
import type { AvatarShape } from '@safespace/shared';
import { useAdmin } from './AdminShell';

export interface UserSummary {
  id: string;
  handle: string;
  avatar: { color: string; shape: AvatarShape };
  status: 'active' | 'suspended' | 'banned';
  suspendedUntil: string | null;
  createdAt: string;
  volunteerStatus: string | null;
  probationRemaining: number | null;
  volunteerRatingAverage: number | null;
  volunteerRatingCount: number;
  volunteerStrikes: number;
  volunteerMaxStrikes: number;
  helpedCount: number;
  ratingAverage: number | null;
  reportsTotal: number;
  reportsLast30Days: number;
  /** IPs banned because of this account. */
  ipBans: number;
  cases: Array<{ id: string; kind: string; status: string; reasons: string[]; resolution: string | null; created_at: string }>;
}

type Action =
  | { action: 'warn' }
  | { action: 'suspend'; days: number }
  | { action: 'unsuspend' }
  | { action: 'ban' }
  | { action: 'ban_ip' }
  | { action: 'unban' }
  | { action: 'volunteer_suspend' }
  | { action: 'volunteer_revoke' }
  | { action: 'volunteer_reinstate' };

/** Account summary + every moderation action. Each action is audit-logged by the server. */
export function UserActions({ user, caseId, onChange }: { user: UserSummary; caseId?: string; onChange: (u: UserSummary) => void }) {
  const t = useTranslations('admin.user');
  const tm = useTranslations('admin.applications');
  const format = useFormatter();
  const errorText = useErrorText();
  const admin = useAdmin();
  const isAdmin = admin?.role === 'admin';
  const [days, setDays] = useState(7);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [identity, setIdentity] = useState<Record<string, string> | null>(null);

  const run = async (body: Action, confirmKey?: string) => {
    if (confirmKey && !window.confirm(t(confirmKey, { handle: user.handle }))) return;
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      const withCase = caseId && ['warn', 'suspend', 'ban', 'ban_ip'].includes(body.action) ? { ...body, caseId } : body;
      onChange(await api<UserSummary>(`/admin/users/${user.id}/actions`, { body: withCase }));
      setDone(t(`done.${body.action}`));
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const showIdentity = async () => {
    setError(null);
    try {
      setIdentity(await api<Record<string, string>>(`/admin/users/${user.id}/identity`));
    } catch (err) {
      setError(errorText(err));
    }
  };

  const hasBadge = user.volunteerStatus === 'active' || user.volunteerStatus === 'probation';

  return (
    <section className="surface p-5 sm:p-6">
      <div className="flex flex-wrap items-center gap-4">
        <Avatar avatar={user.avatar} size={48} />
        <div className="min-w-0 flex-1">
          <p className="text-lg font-semibold">{user.handle}</p>
          <p className="text-sm text-slate">
            {t(`statuses.${user.status}`)}
            {user.suspendedUntil && ` (${format.dateTime(new Date(user.suspendedUntil), { dateStyle: 'short', timeStyle: 'short' })})`}
            {user.volunteerStatus && `, ${t(`volunteer.${user.volunteerStatus}`)}`}
          </p>
        </div>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <div>
          <dt className="text-slate">{t('reports')}</dt>
          <dd className="font-semibold tabular-nums">
            {user.reportsTotal} ({t('last30', { count: user.reportsLast30Days })})
          </dd>
        </div>
        <div>
          <dt className="text-slate">{t('helped')}</dt>
          <dd className="font-semibold tabular-nums">{user.helpedCount}</dd>
        </div>
        <div>
          <dt className="text-slate">{t('rating')}</dt>
          <dd className="font-semibold tabular-nums">{user.ratingAverage ?? '—'}</dd>
        </div>
        {user.volunteerStatus && (
          <div>
            <dt className="text-slate">{t('volunteerRating')}</dt>
            <dd className="font-semibold tabular-nums">
              {user.volunteerRatingAverage ?? '—'} <span className="font-normal text-slate">({t('ratingsCount', { count: user.volunteerRatingCount })})</span>
            </dd>
          </div>
        )}
        {user.volunteerStatus && (
          <div>
            <dt className="text-slate">{t('volunteerStrikes')}</dt>
            <dd className={`font-semibold tabular-nums ${user.volunteerStrikes > 0 ? 'text-ember' : ''}`}>
              {t('strikesOf', { count: user.volunteerStrikes, max: user.volunteerMaxStrikes })}
            </dd>
          </div>
        )}
        {user.status === 'banned' && (
          <div>
            <dt className="text-slate">{t('ipBans')}</dt>
            <dd className={`font-semibold tabular-nums ${user.ipBans > 0 ? 'text-ember' : ''}`}>{user.ipBans > 0 ? user.ipBans : t('ipBansNone')}</dd>
          </div>
        )}
        <div>
          <dt className="text-slate">{t('joined')}</dt>
          <dd className="font-semibold">{format.dateTime(new Date(user.createdAt), { dateStyle: 'medium' })}</dd>
        </div>
      </dl>

      <div className="mt-6 flex flex-wrap items-center gap-2">
        <button type="button" className="btn btn-quiet btn-small" disabled={busy} onClick={() => run({ action: 'warn' })}>
          {t('actions.warn')}
        </button>
        <span className="flex items-center gap-1">
          <label htmlFor="days" className="sr-only">
            {t('days')}
          </label>
          <input
            id="days"
            type="number"
            min={1}
            max={365}
            className="input h-9 min-h-9 w-20 py-1"
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
          />
          <button type="button" className="btn btn-quiet btn-small" disabled={busy} onClick={() => run({ action: 'suspend', days }, 'confirm.suspend')}>
            {t('actions.suspend', { days })}
          </button>
        </span>
        {user.status === 'suspended' && (
          <button type="button" className="btn btn-quiet btn-small" disabled={busy} onClick={() => run({ action: 'unsuspend' })}>
            {t('actions.unsuspend')}
          </button>
        )}
        {isAdmin &&
          (user.status === 'banned' ? (
            <button type="button" className="btn btn-quiet btn-small" disabled={busy} onClick={() => run({ action: 'unban' })}>
              {t('actions.unban')}
            </button>
          ) : (
            <>
              <button type="button" className="btn btn-danger btn-small" disabled={busy} onClick={() => run({ action: 'ban' }, 'confirm.ban')}>
                {t('actions.ban')}
              </button>
              <button type="button" className="btn btn-danger btn-small" disabled={busy} onClick={() => run({ action: 'ban_ip' }, 'confirm.banIp')}>
                {t('actions.banIp')}
              </button>
            </>
          ))}
      </div>

      {user.volunteerStatus && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {hasBadge && (
            <button type="button" className="btn btn-quiet btn-small" disabled={busy} onClick={() => run({ action: 'volunteer_suspend' }, 'confirm.volunteerSuspend')}>
              {t('actions.volunteerSuspend')}
            </button>
          )}
          {isAdmin && hasBadge && (
            <button type="button" className="btn btn-danger btn-small" disabled={busy} onClick={() => run({ action: 'volunteer_revoke' }, 'confirm.volunteerRevoke')}>
              {t('actions.volunteerRevoke')}
            </button>
          )}
          {isAdmin && !hasBadge && (
            <button type="button" className="btn btn-quiet btn-small" disabled={busy} onClick={() => run({ action: 'volunteer_reinstate' })}>
              {t('actions.volunteerReinstate')}
            </button>
          )}
          {isAdmin && (
            <button type="button" className="btn btn-quiet btn-small" onClick={showIdentity}>
              {t('actions.identity')}
            </button>
          )}
        </div>
      )}

      {identity && (
        <dl className="notice notice-warn mt-4 grid gap-1 text-sm">
          <p className="font-semibold">{t('identityNote')}</p>
          {Object.entries(identity).map(([k, v]) => (
            <div key={k}>
              <dt className="inline text-sun-ink/80">{t.has(`identityFields.${k}`) ? t(`identityFields.${k}`) : k}: </dt>
              <dd className="inline">
                {k === 'verificationMethod' && tm.has(`methods.${v}`)
                  ? tm(`methods.${v}`)
                  : k === 'verifiedAt'
                    ? format.dateTime(new Date(v), { dateStyle: 'medium', timeStyle: 'short' })
                    : v}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {done && (
        <p role="status" className="notice notice-calm mt-4 text-sm">
          {done}
        </p>
      )}
      {error && (
        <p role="alert" className="notice notice-urgent mt-4 text-sm">
          {error}
        </p>
      )}
    </section>
  );
}
