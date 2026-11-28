'use client';

import Link from 'next/link';
import { Suspense, useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import type { ChatState } from '@safespace/shared';
import { api, ApiError } from '@/lib/api';
import { useRequireUser } from '@/lib/session';
import { useErrorText } from '@/lib/use-error';
import { Avatar } from '@/components/Avatar';
import { Icon } from '@/components/Icon';
import { ReportForm } from '@/components/ReportForm';

export default function AfterChatPage() {
  return (
    <Suspense>
      <AfterChat />
    </Suspense>
  );
}

function AfterChat() {
  const { id: chatId } = useParams<{ id: string }>();
  const params = useSearchParams();
  const t = useTranslations('after');
  const errorText = useErrorText();
  const { ready } = useRequireUser();

  const [chat, setChat] = useState<ChatState | null>(null);
  const [gone, setGone] = useState(false);
  const [score, setScore] = useState(0);
  const [helped, setHelped] = useState<boolean | null>(null);
  const [rated, setRated] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [reported, setReported] = useState(params.get('reported') === '1');
  const [blocked, setBlocked] = useState(params.get('blocked') === '1');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!ready) return;
    api<ChatState>(`/chats/${chatId}`)
      .then((state) => {
        setChat(state);
        if (state.alreadyReported) setReported(true);
      })
      .catch((err) => {
        if (err instanceof ApiError && err.status === 404) setGone(true);
      });
  }, [ready, chatId]);

  if (!ready) return null;

  const rate = async () => {
    setError(null);
    try {
      await api(`/chats/${chatId}/rate`, { body: { score, helped: helped === true } });
      setRated(true);
    } catch (err) {
      setError(errorText(err));
    }
  };

  const block = async () => {
    try {
      await api(`/chats/${chatId}/block`, { method: 'POST' });
      setBlocked(true);
    } catch (err) {
      setError(errorText(err));
    }
  };

  return (
    <div className="mx-auto max-w-xl px-4 py-12">
      <h1 className="page-title">{t('title')}</h1>
      {chat?.partner && (
        <p className="mt-3 flex items-center gap-2 text-slate">
          <Avatar avatar={chat.partner.avatar} size={28} />
          {t('with', { handle: chat.partner.handle })}
        </p>
      )}

      {gone && <p className="notice notice-calm mt-6">{t('gone')}</p>}

      {chat?.canRate && !rated && (
        <section aria-labelledby="rate-title" className="surface mt-8 p-6">
          <h2 id="rate-title" className="text-lg font-semibold">
            {t('rateTitle')}
          </h2>
          <fieldset className="mt-4">
            <legend className="label">{t('stars')}</legend>
            <div className="flex gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-label={t('starLabel', { count: n })}
                  aria-pressed={score === n}
                  onClick={() => setScore(n)}
                  className={`grid h-11 w-11 place-items-center rounded-full transition-colors hover:bg-fog ${
                    n <= score ? 'text-[#D4A24C]' : 'text-slate hover:text-ink'
                  }`}
                >
                  <Icon name="star" size={26} className={n <= score ? 'fill-current' : ''} />
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset className="mt-5">
            <legend className="label">{t('helped')}</legend>
            <div className="flex gap-2">
              {[true, false].map((v) => (
                <button key={String(v)} type="button" className="chip" aria-pressed={helped === v} onClick={() => setHelped(v)}>
                  {v ? t('yes') : t('no')}
                </button>
              ))}
            </div>
          </fieldset>
          <button type="button" className="btn btn-primary mt-6" disabled={score === 0 || helped === null} onClick={rate}>
            {t('sendRating')}
          </button>
        </section>
      )}
      {rated && <p className="notice notice-calm mt-8">{t('thanks')}</p>}

      {chat && (
        <section aria-labelledby="report-head" className="mt-10">
          <h2 id="report-head" className="text-lg font-semibold">
            {t('reportTitle')}
          </h2>
          {reported ? (
            <p className="notice notice-calm mt-3">{t('reported')}</p>
          ) : reporting ? (
            <div className="surface mt-4 p-6">
              <ReportForm
                chatId={chatId}
                partnerIsVolunteer={chat.partnerIsVolunteer}
                onCancel={() => setReporting(false)}
                onDone={(didBlock) => {
                  setReported(true);
                  setReporting(false);
                  if (didBlock) setBlocked(true);
                }}
              />
            </div>
          ) : (
            <p className="mt-2 max-w-prose leading-relaxed text-slate">{t('reportText')}</p>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-3">
            {!reported && !reporting && (
              <button type="button" className="btn btn-danger" onClick={() => setReporting(true)}>
                {t('reportButton')}
              </button>
            )}
            {blocked ? (
              <p className="text-slate">{t('blocked')}</p>
            ) : (
              chat.partner && (
                <button type="button" className="btn btn-quiet" onClick={block}>
                  {t('blockButton')}
                </button>
              )
            )}
          </div>
        </section>
      )}

      {error && (
        <p role="alert" className="notice notice-urgent mt-6">
          {error}
        </p>
      )}

      <div className="mt-12 flex flex-wrap gap-3 border-t border-line pt-8">
        <Link href="/talk" className="btn btn-primary">
          {t('again')}
        </Link>
        <Link href="/help" className="btn btn-quiet">
          {t('help')}
        </Link>
      </div>
    </div>
  );
}
