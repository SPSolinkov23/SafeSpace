'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useFormatter, useNow, useTranslations } from 'next-intl';
import { api } from '@/lib/api';
import { Icon, type IconName } from '@/components/Icon';
import { Flags, PriorityPill, useReasonText } from './ReasonList';

interface CaseRow {
  id: string;
  kind: string;
  priority: number;
  reasons: string[];
  againstVolunteer: boolean;
  createdAt: string;
  closedAt: string | null;
  resolution: string | null;
  subjectHandle: string | null;
  eventCount: number;
  hasSnapshot: boolean;
}

interface Summary {
  open: number;
  volunteers: number;
  applications: number;
  oldest: string | null;
}

export default function QueuePage() {
  const t = useTranslations('admin.queue');
  const tApps = useTranslations('admin.applications');
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 });
  const reasonText = useReasonText();
  const router = useRouter();
  const [status, setStatus] = useState<'open' | 'closed'>('open');
  const [cases, setCases] = useState<CaseRow[] | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);

  useEffect(() => {
    setCases(null);
    api<{ cases: CaseRow[] }>(`/admin/cases?status=${status}`)
      .then((r) => setCases(r.cases))
      .catch(() => setCases([]));
    api<Summary>('/admin/summary')
      .then(setSummary)
      .catch(() => {});
  }, [status]);

  const stats: Array<{ label: string; value: number; icon: IconName; alert?: boolean; href?: string; note?: string }> = summary
    ? [
        {
          label: t('stats.open'),
          value: summary.open,
          icon: 'flag',
          note: summary.oldest ? t('oldest', { time: format.relativeTime(new Date(summary.oldest), now) }) : undefined,
        },
        { label: t('stats.volunteers'), value: summary.volunteers, icon: 'shield', alert: summary.volunteers > 0 },
        { label: t('stats.applications'), value: summary.applications, icon: 'heart', href: '/admin/applications' },
      ]
    : [];

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[2.2rem] font-semibold leading-tight tracking-[-0.025em]">{t('title')}</h1>
          <p className="mt-2 max-w-[60ch] text-slate">{t('intro')}</p>
        </div>
        <div role="tablist" className="flex rounded-full bg-paper p-1 ring-1 ring-line-soft">
          {(['open', 'closed'] as const).map((s) => (
            <button
              key={s}
              role="tab"
              aria-selected={status === s}
              onClick={() => setStatus(s)}
              className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${status === s ? 'bg-ink text-fog' : 'text-slate hover:text-ink'}`}
            >
              {t(`tabs.${s}`)}
            </button>
          ))}
        </div>
      </div>

      {summary && (
        <dl className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
          {stats.map((s) => {
            const body = (
              <>
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-sm font-medium text-slate">{s.label}</dt>
                  <span
                    aria-hidden="true"
                    className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${s.alert ? 'bg-sun-soft text-sun-ink' : 'bg-lagoon-soft text-lagoon-strong'}`}
                  >
                    <Icon name={s.icon} size={17} />
                  </span>
                </div>
                <dd className={`mt-1 text-[2rem] sm:mt-2 sm:text-[2.6rem] font-semibold leading-none tabular-nums tracking-tight ${s.alert ? 'text-sun-ink' : ''}`}>{s.value}</dd>
                {s.note && status === 'open' && (
                  <dd className="mt-3 flex items-center gap-1.5 text-sm text-slate">
                    <Icon name="clock" size={14} />
                    {s.note}
                  </dd>
                )}
                {s.href && (
                  <dd aria-hidden="true" className="mt-3 flex items-center gap-1.5 text-sm font-medium text-lagoon-strong">
                    {tApps('review')}
                    <Icon name="arrowRight" size={15} className="transition-transform group-hover:translate-x-0.5" />
                  </dd>
                )}
              </>
            );
            return s.href ? (
              <Link key={s.label} href={s.href} className="surface group block p-4 sm:p-5 shadow-[0_12px_30px_-24px_rgba(15,40,38,0.45)] transition-shadow hover:shadow-[0_16px_36px_-22px_rgba(15,40,38,0.55)]">
                {body}
              </Link>
            ) : (
              <div key={s.label} className="surface p-4 sm:p-5 shadow-[0_12px_30px_-24px_rgba(15,40,38,0.45)]">
                {body}
              </div>
            );
          })}
        </dl>
      )}

      {cases === null ? (
        <p className="mt-10 text-slate">{t('loading')}</p>
      ) : cases.length === 0 ? (
        <div className="surface mt-8 flex flex-col items-center p-10 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-lagoon-soft text-lagoon-strong">
            <Icon name="check" size={24} />
          </span>
          <p className="mt-3 text-slate">{t('empty')}</p>
        </div>
      ) : (
        <div className="surface mt-8 overflow-x-auto shadow-[0_12px_30px_-24px_rgba(15,40,38,0.45)]">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-line-soft bg-fog/40 text-slate">
              <tr>
                <th className="px-5 py-3.5 font-medium">{t('cols.priority')}</th>
                <th className="px-5 py-3.5 font-medium">{t('cols.reasons')}</th>
                <th className="px-5 py-3.5 font-medium">{t('cols.subject')}</th>
                <th className="px-5 py-3.5 text-right font-medium">{t('cols.events')}</th>
                <th className="px-5 py-3.5 font-medium">{status === 'open' ? t('cols.created') : t('cols.closed')}</th>
                <th className="w-10 px-3 py-3.5" aria-hidden="true" />
              </tr>
            </thead>
            <tbody>
              {cases.map((c) => (
                <tr
                  key={c.id}
                  onClick={() => router.push(`/admin/cases/${c.id}`)}
                  className="group cursor-pointer border-b border-line-soft align-top transition-colors last:border-0 hover:bg-fog/60"
                >
                  <td className="px-5 py-4">
                    <Link href={`/admin/cases/${c.id}`} onClick={(e) => e.stopPropagation()} className="rounded-full">
                      <PriorityPill priority={c.priority} />
                    </Link>
                  </td>
                  <td className="px-5 py-4">
                    <Flags againstVolunteer={c.againstVolunteer} kind={c.kind} />
                    <span className="mt-1.5 flex flex-wrap gap-1.5">
                      {c.reasons.map((r) => (
                        <span key={r} className="rounded-lg bg-fog px-2.5 py-1">
                          {reasonText(r)}
                        </span>
                      ))}
                    </span>
                  </td>
                  <td className="px-5 py-4 font-medium">{c.subjectHandle ?? '–'}</td>
                  <td className="px-5 py-4 text-right tabular-nums">{c.eventCount}</td>
                  <td className="whitespace-nowrap px-5 py-4 text-slate">
                    <time dateTime={status === 'open' ? c.createdAt : c.closedAt ?? c.createdAt}>
                      {format.relativeTime(new Date(status === 'open' ? c.createdAt : c.closedAt ?? c.createdAt), now)}
                    </time>
                    {status === 'closed' && c.resolution && <span className="block">{t(`resolutions.${c.resolution}`)}</span>}
                  </td>
                  <td className="px-3 py-4 text-slate" aria-hidden="true">
                    <Icon name="arrowRight" size={16} className="transition-transform group-hover:translate-x-0.5 group-hover:text-ink" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
