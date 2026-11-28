'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { useFormatter, useTranslations } from 'next-intl';
import type { AvatarShape } from '@safespace/shared';
import { api, ApiError } from '@/lib/api';
import { Avatar } from '@/components/Avatar';
import { Icon } from '@/components/Icon';

interface ChatRead {
  id: string;
  kind: 'support' | 'mutual';
  createdAt: string;
  people: Array<{ userId: string; handle: string | null; color: string | null; shape: string | null; role: 'talker' | 'listener' | 'mutual' }>;
  messages: Array<{ id: string; senderId: string | null; text: string; at: string }>;
}

/**
 * Read-only view of one open chat. Every load (and every refresh) is an
 * audited read on the server, so it never refreshes by itself.
 */
export default function ReadChatPage() {
  const { id } = useParams<{ id: string }>();
  const t = useTranslations('admin.chats');
  const format = useFormatter();
  const [chat, setChat] = useState<ChatRead | null>(null);
  const [gone, setGone] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setBusy(true);
    try {
      setChat(await api<ChatRead>(`/admin/chats/${id}/messages`, { method: 'POST' }));
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) setGone(true);
    } finally {
      setBusy(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const person = (userId: string | null) => chat?.people.find((p) => p.userId === userId);
  // The first participant (talker, or the first of two mutual) reads on the left.
  const leftId = chat?.people[0]?.userId;

  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/admin/chats" className="inline-flex items-center gap-1.5 text-sm text-slate hover:text-ink">
        <Icon name="arrowLeft" size={15} />
        {t('back')}
      </Link>

      {gone && <p className="notice notice-calm mt-8">{t('gone')}</p>}

      {chat && (
        <>
          <div className="mt-5 flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-[2rem] font-semibold leading-tight tracking-[-0.02em]">{t(`kinds.${chat.kind}`)}</h1>
              <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
                {chat.people.map((p) => (
                  <li key={p.userId} className="flex items-center gap-2">
                    {p.color && p.shape ? <Avatar avatar={{ color: p.color, shape: p.shape as AvatarShape }} size={28} /> : <span className="h-7 w-7 rounded-lg bg-line" />}
                    <Link href={`/admin/users/${p.userId}`} className="font-medium hover:underline">
                      {p.handle ?? t('deleted')}
                    </Link>
                    <span className="text-slate">{t(`roles.${p.role}`)}</span>
                  </li>
                ))}
              </ul>
            </div>
            <button type="button" className="btn btn-quiet btn-small" onClick={() => void load()} disabled={busy}>
              <Icon name="refresh" size={15} />
              {t('refresh')}
            </button>
          </div>

          <p className="notice notice-warn mt-6 flex items-start gap-2.5 text-[0.95rem]">
            <Icon name="shield" size={18} className="mt-0.5" />
            {t('readNote')}
          </p>

          <div className="surface mt-6 p-5 sm:p-6">
            {chat.messages.length === 0 ? (
              <p className="py-6 text-center text-slate">{t('noMessages')}</p>
            ) : (
              <ol className="space-y-3">
                {chat.messages.map((m) => {
                  const p = person(m.senderId);
                  const left = m.senderId === leftId;
                  return (
                    <li key={m.id} className={`flex items-end gap-2.5 ${left ? '' : 'flex-row-reverse'}`}>
                      {p?.color && p.shape ? <Avatar avatar={{ color: p.color, shape: p.shape as AvatarShape }} size={28} /> : <span className="h-7 w-7 shrink-0 rounded-lg bg-line" />}
                      <div className={`max-w-[78%] ${left ? '' : 'text-right'}`}>
                        <p className="mb-1 text-xs text-slate">
                          {p?.handle ?? t('deleted')} ·{' '}
                          <time dateTime={m.at}>{format.dateTime(new Date(m.at), { hour: '2-digit', minute: '2-digit' })}</time>
                        </p>
                        <p
                          className={`inline-block whitespace-pre-wrap break-words rounded-[1.1rem] px-4 py-2.5 text-left leading-snug ${
                            left ? 'rounded-bl-md bg-fog' : 'rounded-br-md bg-lagoon-soft'
                          }`}
                        >
                          {m.text}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
        </>
      )}
    </div>
  );
}
