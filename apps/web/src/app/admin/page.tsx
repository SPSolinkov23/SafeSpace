'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useFormatter, useNow, useTranslations } from 'next-intl';
import { api } from '@/lib/api';
import { Icon } from '@/components/Icon';
import { Flags, PriorityPill, useReasonText } from './ReasonList';

interface CaseRow {
  id: string;
  kind: string;
  priority: number;
  reasons: string[];
  involvesMinor: boolean;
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
  minors: number;
  volunteers: number;
  applications: number;
  oldest: string | null;
}

export default function QueuePage() {
  const t = useTranslations('admin.queue');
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

  const stats = summary
    ? [
        { label: t('stats.open'), value: summary.open, tone: 'text-ink' },
        { label: t('stats.minors'), value: summary.minors, tone: summary.minors ? 'text-ember' : 'text-ink' },
        { label: t('stats.volunteers'), value: summary.volunteers, tone: summary.volunteers ? 'text-sun-ink' : 'text-ink' },
        { label: t('stats.applications'), value: summary.applications, tone: 'text-ink', href: '/admin/applications' },
      ]
    : [];

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="page-title">{t('title')}</h1>
          <p className="mt-2 text-slate">{t('intro')}</p>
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
        <dl className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
          {stats.map((s) => {
            const body = (
              <>
                <dt className="text-sm text-slate">{s.label}</dt>
                <dd className={`mt-1 text-3xl font-semibold tabular-nums tracking-tight ${s.tone}`}>{s.value}</dd>
              </>
            );
            return s.href ? (
              <Link key={s.label} href={s.href} className="surface block p-4 hover:border-line">
                {body}
              </Link>
            ) : (
              <div key={s.label} className="surface p-4">
                {body}
              </div>
            );
          })}
        </dl>
      )}
      {summary?.oldest && status === 'open' && (
        <p className="mt-3 flex items-center gap-1.5 text-sm text-slate">
          <Icon name="clock" size={15} />
          {t('oldest', { time: format.relativeTime(new Date(summary.oldest), now) })}
        </p>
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
        <div className="surface mt-6 overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-line-soft text-slate">
              <tr>
                <th className="px-4 py-3 font-medium">{t('cols.priority')}</th>
                <th className="px-4 py-3 font-medium">{t('cols.reasons')}</th>
                <th className="px-4 py-3 font-medium">{t('cols.subject')}</th>
                <th className="px-4 py-3 text-right font-medium">{t('cols.events')}</th>
                <th className="px-4 py-3 font-medium">{status === 'open' ? t('cols.created') : t('cols.closed')}</th>
              </tr>
            </thead>
            <tbody>
              {cases.map((c) => (
                <tr
                  key={c.id}
                  onClick={() => router.push(`/admin/cases/${c.id}`)}
                  className="cursor-pointer border-b border-line-soft align-top last:border-0 hover:bg-fog/70"
                >
                  <td className="px-4 py-3.5">
                    <Link href={`/admin/cases/${c.id}`} onClick={(e) => e.stopPropagation()} className="rounded-full">
                      <PriorityPill priority={c.priority} />
                    </Link>
                  </td>
                  <td className="px-4 py-3.5">
                    <Flags involvesMinor={c.involvesMinor} againstVolunteer={c.againstVolunteer} kind={c.kind} />
                    <span className="mt-1.5 flex flex-wrap gap-1.5">
                      {c.reasons.map((r) => (
                        <span key={r} className="rounded-lg bg-fog px-2 py-0.5">
                          {reasonText(r)}
                        </span>
                      ))}
                    </span>
                  </td>
                  <td className="px-4 py-3.5 font-medium">{c.subjectHandle ?? '–'}</td>
                  <td className="px-4 py-3.5 text-right tabular-nums">{c.eventCount}</td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-slate">
                    <time dateTime={status === 'open' ? c.createdAt : c.closedAt ?? c.createdAt}>
                      {format.relativeTime(new Date(status === 'open' ? c.createdAt : c.closedAt ?? c.createdAt), now)}
                    </time>
                    {status === 'closed' && c.resolution && <span className="block">{t(`resolutions.${c.resolution}`)}</span>}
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
