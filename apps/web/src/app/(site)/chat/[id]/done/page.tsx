'use client';

import Link from 'next/link';
import { Suspense, useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import type { ChatState } from '@safespace/shared';
import { api, ApiError } from '@/lib/api';
import { useRequireUser } from '@/lib/session';
import { useErrorText } from '@/lib/use-error';
import { Icon } from '@/components/Icon';
import { ReportForm } from '@/components/ReportForm';

export default function AfterChatPage() {
  return (
    <Suspense>
      <AfterChat />
    </Suspense>
  );
}

/**
 * After a chat, in one calm centred column: an optional rating, the next step,
 * and (below, clearly labelled) reporting and blocking while the chat still exists.
 */
function AfterChat() {
  const { id: chatId } = useParams<{ id: string }>();
  const params = useSearchParams();
  const t = useTranslations('after');
  const errorText = useErrorText();
  const { ready } = useRequireUser();

  const [chat, setChat] = useState<ChatState | null>(null);
  const [gone, setGone] = useState(false);
  const [score, setScore] = useState(0);
  const [hovered, setHovered] = useState(0);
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

  const starWords = t.raw('starWords') as string[];
  const shownScore = hovered || score;
  const rating = chat?.canRate && !rated;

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
    <div className="mx-auto max-w-xl px-4 py-14 text-center sm:py-20">
      <h1 className="page-title">{t('title')}</h1>
      {chat?.partner && <p className="mt-2 text-slate">{t('with', { handle: chat.partner.handle })}</p>}

      {gone && <p className="notice notice-calm mt-8">{t('gone')}</p>}

      {rating && (
        <section aria-labelledby="rate-title" className="mt-12">
          <h2 id="rate-title" className="text-xl font-semibold">
            {t('rateTitle')}
          </h2>

          <fieldset className="mt-4">
            <legend className="sr-only">{t('stars')}</legend>
            <div className="flex justify-center gap-1" onMouseLeave={() => setHovered(0)}>
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-label={`${t('starLabel', { count: n })}: ${starWords[n - 1]}`}
                  aria-pressed={score === n}
                  onClick={() => setScore(n)}
                  onMouseEnter={() => setHovered(n)}
                  onFocus={() => setHovered(n)}
                  onBlur={() => setHovered(0)}
                  className={`grid h-14 w-14 place-items-center rounded-full transition-[color,transform] duration-150 hover:bg-paper active:scale-90 ${
                    n <= shownScore ? 'text-[#D4A24C]' : 'text-slate'
                  }`}
                >
                  <Icon name="star" size={34} className={n <= shownScore ? 'fill-current' : ''} />
                </button>
              ))}
            </div>
            {/* The word for the score under the pointer, or the chosen one. */}
            <p aria-live="polite" className="mt-1 h-6 font-medium text-slate">
              {shownScore > 0 ? starWords[shownScore - 1] : ''}
            </p>
          </fieldset>

          <fieldset className="mt-6">
            <legend className="mx-auto mb-3 text-slate">{t('helped')}</legend>
            <div className="flex justify-center gap-2">
              {[true, false].map((v) => (
                <button key={String(v)} type="button" className="chip" aria-pressed={helped === v} onClick={() => setHelped(v)}>
                  {v ? t('yes') : t('no')}
                </button>
              ))}
            </div>
          </fieldset>

          <button type="button" className="btn btn-primary mt-8 h-12 px-8" disabled={score === 0 || helped === null} onClick={rate}>
            {t('sendRating')}
          </button>
        </section>
      )}

      {rated && (
        <p role="status" className="mx-auto mt-12 flex max-w-sm flex-col items-center gap-3 leading-relaxed">
          <span className="grid h-11 w-11 place-items-center rounded-full bg-lagoon-soft text-lagoon-strong">
            <Icon name="check" size={22} />
          </span>
          {t('thanks')}
        </p>
      )}

      {error && (
        <p role="alert" className="notice notice-urgent mt-6">
          {error}
        </p>
      )}

      {/* The next step. While the rating is open its button is the one primary action. */}
      <div className="mt-10 flex flex-wrap justify-center gap-3">
        <Link href="/talk" className={`btn h-12 px-7 ${rating ? 'btn-quiet' : 'btn-primary'}`}>
          {t('again')}
        </Link>
        <Link href="/help" className="btn btn-quiet h-12">
          {t('help')}
        </Link>
      </div>

      {/* Safety: reporting stays possible until the chat is deleted. */}
      {chat && (
        <section aria-labelledby="report-head" className="mt-16 border-t border-line pt-10">
          <h2 id="report-head" className="text-lg font-semibold">
            {t('reportTitle')}
          </h2>
          {reported ? (
            <p className="mt-3 text-slate">{t('reported')}</p>
          ) : reporting ? (
            <div className="surface mt-5 p-6 text-left">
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
            <p className="mx-auto mt-2 max-w-[48ch] leading-relaxed text-slate">{t('reportText')}</p>
          )}

          <div className="mt-5 flex flex-wrap justify-center gap-3">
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
    </div>
  );
}
