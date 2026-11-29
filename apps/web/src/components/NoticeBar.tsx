'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';

/** Messages from moderators (warnings, suspensions, badge changes). */
export function NoticeBar() {
  const t = useTranslations('notices');
  const format = useFormatter();
  const { me, refresh } = useSession();
  if (!me || me.notices.length === 0) return null;

  const dismiss = async (id: string) => {
    await api(`/me/notices/${id}/seen`, { method: 'POST' }).catch(() => {});
    await refresh();
  };

  return (
    <div className="mx-auto max-w-6xl space-y-2 px-4 pt-4 sm:px-6">
      {me.notices.map((n) => (
        <div
          key={n.id}
          role="status"
          className={`notice flex flex-wrap items-center justify-between gap-3 ${
            n.kind === 'volunteer_approved' || n.kind === 'volunteer_reinstated' ? 'notice-calm' : 'notice-warn'
          }`}
        >
          <p>{t(n.kind, { until: n.until ? format.dateTime(new Date(n.until), { dateStyle: 'medium', timeStyle: 'short' }) : '' })}</p>
          <button type="button" className="btn btn-quiet btn-small" onClick={() => dismiss(n.id)}>
            {t('dismiss')}
          </button>
        </div>
      ))}
    </div>
  );
}
