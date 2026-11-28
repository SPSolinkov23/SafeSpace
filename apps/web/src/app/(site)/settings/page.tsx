'use client';

import Link from 'next/link';
import { useState, type FormEvent, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import type { MeResponse, VolunteerState } from '@safespace/shared';
import { api } from '@/lib/api';
import { useRequireUser, useSession } from '@/lib/session';
import { useErrorText } from '@/lib/use-error';
import { Avatar } from '@/components/Avatar';
import { VolunteerBadge } from '@/components/VolunteerBadge';
import { LocaleSwitcher } from '@/components/LocaleSwitcher';
import { AccessKeyPanel } from '@/components/AccessKey';
import { Icon, type IconName } from '@/components/Icon';

function Section({ id, icon, title, children, action }: { id: string; icon: IconName; title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section aria-labelledby={id} className="surface p-5 sm:p-6">
      <div className="flex flex-wrap items-center gap-3">
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-fog text-slate">
          <Icon name={icon} size={19} />
        </span>
        <h2 id={id} className="flex-1 text-lg font-semibold">
          {title}
        </h2>
        {action}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

export default function SettingsPage() {
  const t = useTranslations('settings');
  const tt = useTranslations('topics');
  const ts = useTranslations('styles');
  const errorText = useErrorText();
  const { me, ready } = useRequireUser();
  const { setMe, refresh } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!ready || !me) return null;

  const reroll = async () => {
    setBusy(true);
    try {
      setMe(await api<MeResponse>('/me/reroll', { method: 'POST' }));
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <h1 className="page-title">{t('title')}</h1>

      <div className="mt-8 space-y-4">
        {/* Anonymous identity */}
        <section aria-label={t('look')} className="surface flex flex-wrap items-center gap-4 p-5 sm:p-6">
          <Avatar avatar={me.profile.avatar} size={64} />
          <div className="min-w-0 flex-1">
            <p className="text-sm text-slate">{t('look')}</p>
            <p className="flex flex-wrap items-center gap-2 text-xl font-semibold">
              {me.profile.handle}
              {me.profile.isTrainedVolunteer && <VolunteerBadge />}
            </p>
            <p className="mt-0.5 text-sm text-slate">{t('lookNote')}</p>
          </div>
          <button type="button" className="btn btn-quiet" onClick={reroll} disabled={busy}>
            <Icon name="refresh" size={18} />
            {t('reroll')}
          </button>
        </section>

        <Section
          id="topics"
          icon="sparkle"
          title={t('profile')}
          action={
            <Link href="/profile" className="btn btn-quiet btn-small">
              {t('editProfile')}
            </Link>
          }
        >
          <dl className="grid gap-3 text-[0.95rem] sm:grid-cols-[auto_1fr] sm:gap-x-6">
            <dt className="text-slate">{t('canHelp')}</dt>
            <dd>{me.profile.canHelp.map((x) => tt(x)).join(', ') || t('none')}</dd>
            <dt className="text-slate">{t('needsHelp')}</dt>
            <dd>{me.profile.needsHelp.map((x) => tt(x)).join(', ') || t('none')}</dd>
            <dt className="text-slate">{t('style')}</dt>
            <dd>{ts(me.profile.style)}</dd>
          </dl>
        </Section>

        <Section id="key" icon="key" title={t('accessKey')}>
          <AccessKeyPanel hasKey={me.account.hasAccessKey} />
        </Section>

        <Section id="language" icon="chat" title={t('language')}>
          <LocaleSwitcher className="inline-flex" />
        </Section>

        <VolunteerSection me={me} onChange={refresh} />

        {error && (
          <p role="alert" className="notice notice-urgent">
            {error}
          </p>
        )}

        <LeaveSection hasKey={me.account.hasAccessKey} />
      </div>
    </div>
  );
}

function VolunteerSection({ me, onChange }: { me: MeResponse; onChange: () => Promise<unknown> }) {
  const t = useTranslations('settings.volunteer');
  const errorText = useErrorText();
  const [cap, setCap] = useState(me.volunteer?.dailyCapMinutes ?? 120);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const v = me.volunteer;
  const app = me.application;

  const saveCap = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api<{ volunteer: VolunteerState }>('/volunteer/settings', { method: 'PUT', body: { dailyCapMinutes: cap } });
      setSaved(true);
      await onChange();
    } catch (err) {
      setError(errorText(err));
    }
  };

  return (
    <Section id="volunteer" icon="heart" title={v ? t('titleVolunteer') : t('title')}>
      {v && (v.status === 'active' || v.status === 'probation') && (
        <form onSubmit={saveCap} className="space-y-3">
          <p className="text-slate">{v.status === 'probation' ? t('probation', { count: v.probationRemaining }) : t('active')}</p>
          {/* Their volunteer rating, and the rule that can remove the badge. */}
          <div className="rounded-2xl bg-fog px-4 py-3">
            {v.ratingAverage !== null ? (
              <p className="flex items-center gap-2 font-medium">
                <Icon name="star" size={18} className="fill-current text-[#D4A24C]" />
                {t('rating', { average: v.ratingAverage, count: v.ratingCount })}
              </p>
            ) : (
              <>
                {/* Hidden until there are enough ratings: show how many are left. */}
                <p className="flex items-center gap-2 font-medium">
                  <Icon name="star" size={18} className="text-slate" />
                  {t('ratingHidden', { left: Math.max(0, v.minRatings - v.ratingCount) })}
                </p>
                <div role="img" aria-label={t('ratingProgress', { count: v.ratingCount, min: v.minRatings })} className="mt-2.5 flex gap-1.5">
                  {Array.from({ length: v.minRatings }, (_, i) => (
                    <span key={i} className={`h-1.5 flex-1 rounded-full ${i < v.ratingCount ? 'bg-[#D4A24C]' : 'bg-line'}`} />
                  ))}
                </div>
              </>
            )}
            <p className="mt-2.5 text-sm leading-relaxed text-slate">{t('ratingRule', { min: v.minRatings, avg: v.minAverageRating })}</p>
          </div>
          <div>
            <label htmlFor="cap" className="label">
              {t('cap')}
            </label>
            <div className="flex flex-wrap items-center gap-3">
              <input
                id="cap"
                type="number"
                min={15}
                max={v.maxDailyCapMinutes}
                step={15}
                className="input w-32"
                value={cap}
                onChange={(e) => {
                  setCap(Number(e.target.value));
                  setSaved(false);
                }}
              />
              <button type="submit" className="btn btn-quiet">
                {saved ? t('saved') : t('save')}
              </button>
            </div>
            <span className="hint">{t('capHint', { max: v.maxDailyCapMinutes })}</span>
          </div>
        </form>
      )}
      {v && (v.status === 'suspended' || v.status === 'revoked') && <p className="notice notice-warn">{t(`status.${v.status}`)}</p>}

      {!v && (
        <div>
          <p className="max-w-prose leading-relaxed text-slate">{t('intro')}</p>
          {app?.status === 'awaiting_review' && <p className="notice notice-calm mt-3">{t('status.awaiting_review')}</p>}
          {app?.status === 'rejected' && <p className="notice notice-warn mt-3">{t('status.rejected')}</p>}
          <Link href="/volunteer" className="btn btn-quiet mt-4">
            {app?.status === 'training' || app?.status === 'awaiting_review' ? t('continue') : t('start')}
          </Link>
        </div>
      )}
      {error && (
        <p role="alert" className="notice notice-urgent mt-3">
          {error}
        </p>
      )}
    </Section>
  );
}

function LeaveSection({ hasKey }: { hasKey: boolean }) {
  const t = useTranslations('settings.leave');
  const errorText = useErrorText();
  const router = useRouter();
  const { setMe } = useSession();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const forget = async () => {
    setError(null);
    try {
      await api('/me/delete', { method: 'POST' });
      setMe(null);
      router.push('/');
    } catch (err) {
      setError(errorText(err));
    }
  };

  const signOut = async () => {
    await api('/auth/logout', { method: 'POST' }).catch(() => {});
    setMe(null);
    router.push('/');
  };

  return (
    <Section id="leave" icon="trash" title={t('title')}>
      <p className="max-w-prose leading-relaxed text-slate">{t('text')}</p>
      {!confirming ? (
        <div className="mt-4 flex flex-wrap gap-3">
          <button type="button" className="btn btn-danger" onClick={() => setConfirming(true)}>
            {t('forget')}
          </button>
          {hasKey && (
            <button type="button" className="btn btn-quiet" onClick={signOut}>
              <Icon name="leave" size={18} />
              {t('signOut')}
            </button>
          )}
        </div>
      ) : (
        <div className="notice notice-urgent mt-4">
          <p className="font-semibold">{t('confirmTitle')}</p>
          <p className="mt-1">{t('confirmText')}</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button type="button" className="btn btn-danger bg-paper" onClick={forget}>
              {t('confirm')}
            </button>
            <button type="button" className="btn btn-quiet bg-paper" onClick={() => setConfirming(false)}>
              {t('cancel')}
            </button>
          </div>
        </div>
      )}
      {hasKey && <p className="hint mt-3">{t('signOutHint')}</p>}
      {error && (
        <p role="alert" className="notice notice-urgent mt-3">
          {error}
        </p>
      )}
    </Section>
  );
}
