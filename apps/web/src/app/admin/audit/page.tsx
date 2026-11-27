'use client';

import { useEffect, useState } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { api } from '@/lib/api';

interface Entry {
  id: string;
  admin: string;
  action: string;
  targetType: string | null;
  targetId: string | null;
  details: Record<string, unknown>;
  at: string;
}

export default function AuditPage() {
  const t = useTranslations('admin.audit');
  const format = useFormatter();
  const [entries, setEntries] = useState<Entry[]>([]);
  const [more, setMore] = useState(true);

  const load = async (before?: string) => {
    const res = await api<{ entries: Entry[] }>(`/admin/audit${before ? `?before=${before}` : ''}`);
    setEntries((prev) => (before ? [...prev, ...res.entries] : res.entries));
    setMore(res.entries.length === 100);
  };

  useEffect(() => {
    void load();
  }, []);

  return (
    <div>
      <h1 className="page-title">{t('title')}</h1>
      <p className="mt-2 max-w-prose text-slate">{t('intro')}</p>
      <div className="surface mt-8 overflow-x-auto">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="border-b border-line text-slate">
            <tr>
              <th className="px-4 py-3 font-medium">{t('cols.time')}</th>
              <th className="px-4 py-3 font-medium">{t('cols.admin')}</th>
              <th className="px-4 py-3 font-medium">{t('cols.action')}</th>
              <th className="px-4 py-3 font-medium">{t('cols.target')}</th>
              <th className="px-4 py-3 font-medium">{t('cols.details')}</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((e) => (
              <tr key={e.id} className="border-b border-line align-top last:border-0">
                <td className="whitespace-nowrap px-4 py-2.5 tabular-nums text-slate">
                  {format.dateTime(new Date(e.at), { dateStyle: 'short', timeStyle: 'medium' })}
                </td>
                <td className="px-4 py-2.5">{e.admin}</td>
                <td className="px-4 py-2.5 font-medium">{t.has(`actions.${e.action}`) ? t(`actions.${e.action}`) : e.action}</td>
                <td className="px-4 py-2.5 font-mono text-xs text-slate">{e.targetType ? `${e.targetType}:${e.targetId?.slice(0, 8)}` : ''}</td>
                <td className="px-4 py-2.5 font-mono text-xs text-slate">{Object.keys(e.details).length ? JSON.stringify(e.details) : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {more && entries.length > 0 && (
        <button type="button" className="btn btn-quiet mt-4" onClick={() => load(entries[entries.length - 1].id)}>
          {t('more')}
        </button>
      )}
    </div>
  );
}
