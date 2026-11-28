'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useFormatter, useNow, useTranslations } from 'next-intl';
import type { AvatarShape } from '@safespace/shared';
import { api } from '@/lib/api';
import { Avatar } from '@/components/Avatar';
import { Icon } from '@/components/Icon';

interface OpenChat {
  id: string;
  kind: 'support' | 'mutual';
  createdAt: string;
  lastActivityAt: string;
  expiresAt: string;
  crisis: boolean;
  probation: boolean;
  withVolunteer: boolean;
  reported: boolean;
  messageCount: number;
  caseId: string | null;
  people: Array<{ userId: string; handle: string | null; color: string | null; shape: string | null; role: 'talker' | 'listener' | 'mutual'; left: boolean }>;
}

const REFRESH_MS = 30_000;

/**
 * Open chats, overview only: who is talking (anonymous handles and roles), for
 * how long, and any safety flags. No message text, by design: reported and
 * flagged chats are read through their case.
 */
export default function OpenChatsPage() {
  const t = useTranslations('admin.chats');
  const format = useFormatter();
  const now = useNow({ updateInterval: 30_000 });
  const [chats, setChats] = useState<OpenChat[] | null>(null);

  useEffect(() => {
    let alive = true;
    const load = () =>
      api<{ chats: OpenChat[] }>('/admin/chats')
        .then((r) => alive && setChats(r.chats))
        .catch(() => alive && setChats([]));
    void load();
    const id = setInterval(load, REFRESH_MS);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  return (
    <div>
      <h1 className="text-[2.2rem] font-semibold leading-tight tracking-[-0.025em]">{t('title')}</h1>
      <p className="mt-2 max-w-[64ch] text-slate">{t('intro')}</p>
      <p className="mt-2 flex items-center gap-1.5 text-sm text-slate">
        <Icon name="refresh" size={14} />
        {t('updated')}
      </p>

      {chats === null ? (
        <p className="mt-10 text-slate">{t('loading')}</p>
      ) : chats.length === 0 ? (
        <div className="surface mt-8 flex flex-col items-center p-10 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-lagoon-soft text-lagoon-strong">
            <Icon name="chat" size={24} />
          </span>
          <p className="mt-3 text-slate">{t('empty')}</p>
        </div>
      ) : (
        <div className="surface mt-8 overflow-x-auto shadow-[0_12px_30px_-24px_rgba(15,40,38,0.45)]">
          <table className="w-full min-w-[860px] text-left text-sm">
            <thead className="border-b border-line-soft bg-fog/40 text-slate">
              <tr>
                <th className="px-5 py-3.5 font-medium">{t('cols.people')}</th>
                <th className="px-5 py-3.5 font-medium">{t('cols.kind')}</th>
                <th className="px-5 py-3.5 font-medium">{t('cols.started')}</th>
                <th className="px-5 py-3.5 font-medium">{t('cols.activity')}</th>
                <th className="px-5 py-3.5 text-right font-medium">{t('cols.messages')}</th>
                <th className="px-5 py-3.5 font-medium">{t('cols.flags')}</th>
              </tr>
            </thead>
            <tbody>
              {chats.map((c) => (
                <tr key={c.id} className="border-b border-line-soft align-top last:border-0">
                  <td className="px-5 py-4">
                    <ul className="space-y-2">
                      {c.people.map((p) => (
                        <li key={p.userId} className="flex items-center gap-2.5">
                          {p.color && p.shape ? (
                            <Avatar avatar={{ color: p.color, shape: p.shape as AvatarShape }} size={28} />
                          ) : (
                            <span className="h-7 w-7 rounded-lg bg-line" />
                          )}
                          <Link href={`/admin/users/${p.userId}`} className="font-medium hover:underline">
                            {p.handle ?? t('deleted')}
                          </Link>
                          <span className="text-slate">
                            {t(`roles.${p.role}`)}
                            {p.left && ` · ${t('flags.left')}`}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </td>
                  <td className="px-5 py-4">{t(`kinds.${c.kind}`)}</td>
                  <td className="whitespace-nowrap px-5 py-4 text-slate">
                    <time dateTime={c.createdAt}>{format.relativeTime(new Date(c.createdAt), now)}</time>
                  </td>
                  <td className="whitespace-nowrap px-5 py-4 text-slate">
                    <time dateTime={c.lastActivityAt}>{format.relativeTime(new Date(c.lastActivityAt), now)}</time>
                  </td>
                  <td className="px-5 py-4 text-right tabular-nums">{c.messageCount}</td>
                  <td className="px-5 py-4">
                    <span className="flex flex-wrap gap-1.5">
                      {c.crisis && <span className="rounded-full bg-ember px-2.5 py-0.5 text-xs font-semibold text-paper">{t('flags.crisis')}</span>}
                      {c.reported && <span className="rounded-full bg-sun-soft px-2.5 py-0.5 text-xs font-semibold text-sun-ink">{t('flags.reported')}</span>}
                      {c.withVolunteer && <span className="rounded-full bg-lagoon-soft px-2.5 py-0.5 text-xs font-semibold text-lagoon-strong">{t('flags.volunteer')}</span>}
                      {c.probation && <span className="rounded-full bg-fog px-2.5 py-0.5 text-xs font-semibold">{t('flags.probation')}</span>}
                    </span>
                    <Link href={`/admin/chats/${c.id}`} className="btn btn-quiet btn-small mt-2.5">
                      <Icon name="chat" size={15} />
                      {t('read')}
                    </Link>
                    {c.caseId && (
                      <Link href={`/admin/cases/${c.caseId}`} className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-lagoon-strong hover:underline">
                        {t('openCase')}
                        <Icon name="arrowRight" size={14} />
                      </Link>
                    )}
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
