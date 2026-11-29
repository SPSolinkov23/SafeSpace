'use client';

import Link from 'next/link';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useFormatter, useTranslations } from 'next-intl';
import type { ChatEndReason, ChatMessage, ChatState, SafetyBlockCode, SendResult, SoftWarningCode } from '@safespace/shared';
import { api, ApiError } from '@/lib/api';
import { useRequireUser, useSession } from '@/lib/session';
import { getSocket } from '@/lib/socket';
import { Avatar } from '@/components/Avatar';
import { VolunteerBadge } from '@/components/VolunteerBadge';
import { RatingBadge } from '@/components/RatingBadge';
import { CrisisBanner } from '@/components/CrisisBanner';
import { Dialog } from '@/components/Dialog';
import { ReportForm } from '@/components/ReportForm';
import { Icon } from '@/components/Icon';

type Blocked = { code: SafetyBlockCode; strikeLevel: 'normal' | 'strong' | 'flagged' };

const MAX_LENGTH = 2000;
const GROUP_GAP_MS = 5 * 60_000;
const DIVIDER_GAP_MS = 20 * 60_000;

export default function ChatPage() {
  const { id: chatId } = useParams<{ id: string }>();
  const t = useTranslations('chat');
  const ts = useTranslations('safety');
  const format = useFormatter();
  const router = useRouter();
  const { me, ready } = useRequireUser();
  const { refresh } = useSession();

  const [chat, setChat] = useState<ChatState | null>(null);
  const [gone, setGone] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [liveIds, setLiveIds] = useState<Set<string>>(() => new Set());
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [partnerTyping, setPartnerTyping] = useState(false);
  const [expiryWarning, setExpiryWarning] = useState(false);
  const [crisis, setCrisis] = useState<'self' | 'partner' | null>(null);
  const [crisisHidden, setCrisisHidden] = useState(false);
  const [personalNote, setPersonalNote] = useState(false);
  const [blocked, setBlocked] = useState<Blocked | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<SoftWarningCode[] | null>(null);
  const [dialog, setDialog] = useState<'leave' | 'block' | 'report' | null>(null);
  const [ended, setEnded] = useState<{ reason: ChatEndReason; byMe: boolean } | null>(null);
  const [unseen, setUnseen] = useState(0);

  const listRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const atBottom = useRef(true);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTypingSent = useRef(0);

  const load = useCallback(async () => {
    try {
      const state = await api<ChatState>(`/chats/${chatId}`);
      setChat(state);
      setMessages(state.messages);
      setExpiryWarning(state.expiryWarning);
      setCrisis(state.crisisRole);
      if (state.status === 'ended') setEnded({ reason: state.endReason ?? 'left', byMe: state.iLeft });
    } catch (err) {
      if (err instanceof ApiError && (err.status === 404 || err.code === 'chat_expired')) setGone(true);
    }
  }, [chatId]);

  useEffect(() => {
    if (ready) void load();
  }, [ready, load]);

  const addMessage = useCallback((message: ChatMessage) => {
    setMessages((prev) => (prev.some((m) => m.id === message.id) ? prev : [...prev, message]));
    setLiveIds((prev) => new Set(prev).add(message.id));
    if (!message.mine && !atBottom.current) setUnseen((n) => n + 1);
  }, []);

  // Live events for this chat.
  useEffect(() => {
    const s = getSocket();
    const mine = (data: { chatId: string }) => data.chatId === chatId;
    const onMessage = (data: { chatId: string; message: ChatMessage }) => {
      if (!mine(data)) return;
      addMessage(data.message);
      if (!data.message.mine) setPartnerTyping(false);
    };
    const onTyping = (data: { chatId: string }) => {
      if (!mine(data)) return;
      setPartnerTyping(true);
      if (typingTimer.current) clearTimeout(typingTimer.current);
      typingTimer.current = setTimeout(() => setPartnerTyping(false), 3500);
    };
    const onEnded = (data: { chatId: string; reason: ChatEndReason; byMe: boolean }) => {
      if (!mine(data)) return;
      setEnded({ reason: data.reason, byMe: data.byMe });
      setChat((c) => (c ? { ...c, status: 'ended' } : c));
      setPartnerTyping(false);
      void refresh();
    };
    const onWarning = (data: { chatId: string }) => mine(data) && setExpiryWarning(true);
    const onReset = (data: { chatId: string }) => mine(data) && setExpiryWarning(false);
    const onDeleted = (data: { chatId: string }) => mine(data) && setGone(true);
    const onSafety = (data: { chatId: string; kind: 'crisis' | 'personal_question'; audience: 'self' | 'partner' }) => {
      if (!mine(data)) return;
      if (data.kind === 'crisis') {
        setCrisis(data.audience);
        setCrisisHidden(false);
      } else setPersonalNote(true);
    };
    const onReconnect = () => void load();

    s.on('chat:message', onMessage);
    s.on('chat:typing', onTyping);
    s.on('chat:ended', onEnded);
    s.on('chat:expiry_warning', onWarning);
    s.on('chat:expiry_reset', onReset);
    s.on('chat:deleted', onDeleted);
    s.on('chat:safety', onSafety);
    s.on('connect', onReconnect);
    return () => {
      s.off('chat:message', onMessage);
      s.off('chat:typing', onTyping);
      s.off('chat:ended', onEnded);
      s.off('chat:expiry_warning', onWarning);
      s.off('chat:expiry_reset', onReset);
      s.off('chat:deleted', onDeleted);
      s.off('chat:safety', onSafety);
      s.off('connect', onReconnect);
    };
  }, [chatId, load, refresh, addMessage]);

  const scrollToBottom = useCallback((smooth = false) => {
    const el = listRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
    setUnseen(0);
  }, []);

  // Follow the conversation only when the reader is already at the bottom.
  useLayoutEffect(() => {
    const last = messages[messages.length - 1];
    if (atBottom.current || last?.mine) scrollToBottom();
  }, [messages, partnerTyping, crisis, personalNote, scrollToBottom]);

  const onScroll = () => {
    const el = listRef.current;
    if (!el) return;
    atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    if (atBottom.current) setUnseen(0);
  };

  // Grow the composer with its content (up to ~6 lines).
  useLayoutEffect(() => {
    const el = composerRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 168)}px`;
  }, [text]);

  const send = (confirmed: boolean) => {
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    setSendError(null);
    setBlocked(null);
    getSocket().emit('chat:send', { chatId, text: body, confirm: confirmed }, (res: SendResult) => {
      setSending(false);
      if (res.ok) {
        setText('');
        setConfirm(null);
        addMessage(res.message);
        composerRef.current?.focus();
        return;
      }
      if (res.error === 'needs_confirm') setConfirm(res.warnings);
      else if ('strikeLevel' in res) setBlocked({ code: res.error, strikeLevel: res.strikeLevel });
      else setSendError(t(`sendErrors.${res.error}`));
    });
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    send(false);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send(false);
    }
  };

  const onType = (value: string) => {
    setText(value);
    if (blocked) setBlocked(null);
    const now = Date.now();
    if (value && now - lastTypingSent.current > 2500) {
      lastTypingSent.current = now;
      getSocket().emit('chat:typing', { chatId });
    }
  };

  const leave = async () => {
    setDialog(null);
    await api(`/chats/${chatId}/leave`, { method: 'POST' }).catch(() => {});
    router.push(`/chat/${chatId}/done`);
  };

  const blockPartner = async () => {
    setDialog(null);
    await api(`/chats/${chatId}/block`, { method: 'POST' }).catch(() => {});
    router.push(`/chat/${chatId}/done?blocked=1`);
  };

  if (!ready || !me) return null;

  if (gone) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-paper text-slate">
          <Icon name="clock" size={26} />
        </span>
        <h1 className="page-title mt-5">{t('goneTitle')}</h1>
        <p className="mt-3 text-slate">{t('goneText')}</p>
        <Link href="/talk" className="btn btn-primary mt-7">
          {t('talkAgain')}
        </Link>
      </div>
    );
  }

  if (!chat) return <p className="px-4 py-20 text-center text-slate">{t('loading')}</p>;

  const partner = chat.partner;
  const partnerName = partner?.handle ?? t('deletedAccount');
  const isEnded = ended !== null || chat.status === 'ended';
  const meta = partner
    ? [
        partner.helpedCount > 0 ? t('helped', { count: partner.helpedCount }) : null,
        t(`prefers.${partner.style}`),
      ].filter(Boolean)
    : [];

  const reportLabel = chat.alreadyReported ? t('reported') : t('report');

  /* The ground rules: at the top of the conversation on small screens, in the side panel on large ones. */
  const rules = (id: string, framed: boolean) => (
    <section
      aria-labelledby={id}
      className={framed ? 'mx-auto mb-7 max-w-md rounded-2xl border border-line-soft bg-paper/70 p-4 text-[0.92rem] lg:hidden' : 'text-[0.92rem]'}
    >
      <h2 id={id} className="mb-3 font-semibold">
        {t('rulesLabel')}
      </h2>
      <ul className="space-y-2.5">
        <li className="flex gap-3">
          <Icon name="eyeOff" size={18} className="mt-0.5 text-lagoon" />
          <span className="font-medium">{t('rules.privacy')}</span>
        </li>
        <li className="flex gap-3">
          <Icon name="heart" size={18} className="mt-0.5 text-lagoon" />
          <span>{t('rules.disclaimer')}</span>
        </li>
        <li className="flex gap-3 text-slate">
          <Icon name="clock" size={18} className="mt-0.5" />
          <span>{t('rules.screenshots', { hours: 5 })}</span>
        </li>
        {chat.mayBeReviewed && (
          <li className="flex gap-3 text-slate">
            <Icon name="shield" size={18} className="mt-0.5" />
            <span>{t('rules.review')}</span>
          </li>
        )}
      </ul>
    </section>
  );

  return (
    <>
    {/* Phones and tablets: one column. Large screens: a side panel plus the conversation, filling the window. */}
    <div className="flex h-[calc(100dvh-3.5rem)] flex-col lg:grid lg:grid-cols-[20rem_minmax(0,1fr)] xl:grid-cols-[22rem_minmax(0,1fr)]">
      <aside aria-label={t('aboutPartner', { handle: partnerName })} className="hidden min-h-0 flex-col overflow-y-auto border-r border-line-soft lg:flex">
        <div className="border-b border-line-soft p-6">
          {partner ? <Avatar avatar={partner.avatar} size={64} /> : <span className="block h-16 w-16 rounded-2xl bg-line" />}
          <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1">
            <h1 className="break-all text-xl font-semibold leading-tight">{partnerName}</h1>
            {partner?.isTrainedVolunteer && <VolunteerBadge />}
            {partner && partner.ratingAverage !== null && <RatingBadge rating={partner.ratingAverage} count={partner.ratingCount} showCount />}
          </div>
          {meta.length > 0 && <p className="mt-1 text-sm leading-relaxed text-slate">{meta.join(', ')}</p>}
          <div className="mt-5 flex flex-col gap-2">
            <button type="button" className="btn btn-quiet justify-start" onClick={() => setDialog('report')} disabled={chat.alreadyReported}>
              <Icon name="flag" size={18} />
              {reportLabel}
            </button>
            {!isEnded && (
              <>
                <button type="button" className="btn btn-quiet justify-start" onClick={() => setDialog('block')}>
                  <Icon name="block" size={18} />
                  {t('block')}
                </button>
                <button type="button" className="btn btn-danger justify-start" onClick={() => setDialog('leave')}>
                  <Icon name="leave" size={18} />
                  {t('leave')}
                </button>
              </>
            )}
          </div>
        </div>
        <div className="flex-1 p-6">{rules('rules-side', false)}</div>
      </aside>

      <div className="flex min-h-0 flex-1 flex-col">
      {/* Who you're talking to (phones and tablets; the side panel shows this on large screens) */}
      <div className="flex items-center gap-3 border-b border-line-soft px-4 py-3 lg:hidden">
        {partner ? <Avatar avatar={partner.avatar} size={46} /> : <span className="h-[46px] w-[46px] rounded-xl bg-line" />}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h1 className="truncate text-lg font-semibold leading-tight">{partnerName}</h1>
            {partner?.isTrainedVolunteer && <VolunteerBadge />}
            {partner && partner.ratingAverage !== null && <RatingBadge rating={partner.ratingAverage} count={partner.ratingCount} />}
          </div>
          {meta.length > 0 && <p className="mt-0.5 truncate text-sm text-slate">{meta.join(', ')}</p>}
        </div>
        <div className="flex items-center gap-0.5 sm:gap-1.5">
          <button
            type="button"
            className="chat-action"
            onClick={() => setDialog('report')}
            disabled={chat.alreadyReported}
            title={chat.alreadyReported ? t('reported') : t('report')}
          >
            <Icon name="flag" size={18} />
            <span className="sr-only sm:not-sr-only">{chat.alreadyReported ? t('reported') : t('report')}</span>
          </button>
          {!isEnded && (
            <>
              <button type="button" className="chat-action" onClick={() => setDialog('block')} title={t('block')}>
                <Icon name="block" size={18} />
                <span className="sr-only sm:not-sr-only">{t('block')}</span>
              </button>
              <button
                type="button"
                className="chat-action chat-action-danger"
                onClick={() => setDialog('leave')}
                title={t('leave')}
              >
                <Icon name="leave" size={18} />
                <span className="sr-only sm:not-sr-only">{t('leave')}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Who shares and who listens, visible from the first message */}
      <p
        className="flex items-center justify-center gap-2 border-b border-line-soft bg-lagoon-soft/60 px-4 py-1.5 text-center text-sm text-lagoon-strong"
        data-testid="chat-roles"
      >
        <Icon name={chat.kind === 'mutual' ? 'users' : chat.myRole === 'listener' ? 'heart' : 'chat'} size={16} />
        {t(`roles.${chat.myRole}`, { handle: partnerName })}
      </p>

      {/* Conversation */}
      <div className="relative min-h-0 flex-1">
        <div ref={listRef} onScroll={onScroll} className="h-full overflow-y-auto px-4 py-5 sm:px-6 lg:px-10 lg:py-8" aria-live="polite" aria-relevant="additions">
          {rules('rules-title', true)}

          {messages.length === 0 && !isEnded && <p className="my-8 text-center text-slate">{t('empty')}</p>}

          <ol>
            {messages.map((m, i) => {
              const prev = messages[i - 1];
              const next = messages[i + 1];
              const at = new Date(m.at).getTime();
              const showDivider = !prev || at - new Date(prev.at).getTime() > DIVIDER_GAP_MS;
              const joinsPrev = !showDivider && prev && prev.mine === m.mine && at - new Date(prev.at).getTime() < GROUP_GAP_MS;
              const joinsNext = next && next.mine === m.mine && new Date(next.at).getTime() - at < GROUP_GAP_MS;
              const corner = m.mine
                ? `${joinsPrev ? 'rounded-tr-md' : ''} ${joinsNext ? 'rounded-br-md' : 'rounded-br-[0.4rem]'}`
                : `${joinsPrev ? 'rounded-tl-md' : ''} ${joinsNext ? 'rounded-bl-md' : 'rounded-bl-[0.4rem]'}`;
              return (
                <li key={m.id} className={liveIds.has(m.id) ? 'message-in' : undefined}>
                  {showDivider && (
                    <p className="my-4 text-center text-xs font-medium text-slate">
                      {format.dateTime(new Date(m.at), { weekday: 'short', hour: '2-digit', minute: '2-digit' })}
                    </p>
                  )}
                  <div className={`flex ${m.mine ? 'justify-end' : 'justify-start'} ${joinsPrev ? 'mt-1' : 'mt-3'}`}>
                    <div
                      className={`max-w-[82%] rounded-[1.25rem] px-4 py-2.5 sm:max-w-[72%] lg:max-w-[min(62%,40rem)] ${corner} ${
                        m.mine ? 'bg-lagoon text-on-lagoon' : 'border border-theirs-line bg-theirs'
                      }`}
                    >
                      <span className="sr-only">{m.mine ? t('you') : partnerName}: </span>
                      <p className="whitespace-pre-wrap break-words leading-snug">{m.text}</p>
                      {!joinsNext && (
                        <time dateTime={m.at} className={`mt-1 block text-right text-[0.7rem] ${m.mine ? 'opacity-75' : 'text-slate'}`}>
                          {format.dateTime(new Date(m.at), { hour: '2-digit', minute: '2-digit' })}
                        </time>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>

          {partnerTyping && !isEnded && (
            <div className="mt-3 flex items-end gap-2" aria-label={t('typing', { handle: partnerName })}>
              <span className="flex gap-1 rounded-[1.25rem] rounded-bl-[0.4rem] border border-theirs-line bg-theirs px-4 py-3.5">
                <span className="typing-dot h-1.5 w-1.5 rounded-full bg-slate" />
                <span className="typing-dot h-1.5 w-1.5 rounded-full bg-slate" />
                <span className="typing-dot h-1.5 w-1.5 rounded-full bg-slate" />
              </span>
            </div>
          )}

          {personalNote && (
            <div className="notice notice-warn mx-auto mt-6 flex max-w-2xl items-start gap-3 text-[0.95rem]">
              <Icon name="shield" size={20} className="mt-0.5" />
              <p className="flex-1">{ts('personalQuestion')}</p>
              <button type="button" className="shrink-0 text-sm underline underline-offset-2" onClick={() => setPersonalNote(false)}>
                {ts('hide')}
              </button>
            </div>
          )}

          {crisis && !crisisHidden && (
            <div className="mx-auto mt-6 max-w-2xl">
              <CrisisBanner audience={crisis} onHide={() => setCrisisHidden(true)} />
            </div>
          )}

          {isEnded && (
            <div className="mx-auto mt-8 max-w-md rounded-2xl border border-line-soft bg-paper p-5 text-center">
              <p className="font-medium">{endedText(t, ended, partnerName)}</p>
              <p className="mt-1 text-sm text-slate">{t('endedHint')}</p>
              <div className="mt-4 flex flex-wrap justify-center gap-3">
                <Link href="/talk" className="btn btn-primary">
                  <Icon name="chat" size={18} />
                  {t('newConversation')}
                </Link>
                <Link href={`/chat/${chatId}/done`} className="btn btn-quiet">
                  {t('rateOrReport')}
                </Link>
              </div>
            </div>
          )}
        </div>

        {unseen > 0 && (
          <button
            type="button"
            onClick={() => scrollToBottom(true)}
            className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-ink px-4 py-2 text-sm font-medium text-fog shadow-lg"
          >
            <Icon name="arrowDown" size={16} />
            {t('newMessages', { count: unseen })}
          </button>
        )}
      </div>

      {/* Composer */}
      {!isEnded && (
        <div className="border-t border-line-soft bg-fog px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:px-6 lg:px-10 lg:pb-5 lg:pt-4">
          {expiryWarning && (
            <p role="status" className="notice notice-warn mb-3 flex items-center gap-2 text-[0.95rem]">
              <Icon name="clock" size={18} />
              {t('expiryWarning')}
            </p>
          )}
          {blocked && (
            <div role="alert" className="notice notice-urgent mb-3 flex gap-3 text-[0.95rem]">
              <Icon name="shield" size={20} className="mt-0.5 text-ember" />
              <div>
                <p className="font-semibold">{ts(`blocked.${blocked.code}`)}</p>
                {blocked.strikeLevel !== 'normal' && (
                  <p className="mt-1">{ts(`${blocked.code === 'abuse_blocked' || blocked.code === 'profanity_blocked' ? 'abuse' : 'strike'}.${blocked.strikeLevel}`)}</p>
                )}
              </div>
            </div>
          )}
          {sendError && (
            <p role="alert" className="notice notice-warn mb-3 text-[0.95rem]">
              {sendError}
            </p>
          )}
          {/* The field draws the focus ring for the textarea inside it (no second outline). */}
          <form
            onSubmit={onSubmit}
            className="flex items-end gap-2 rounded-[1.5rem] border-[1.5px] border-line bg-paper p-1.5 pl-4 transition-shadow focus-within:border-lagoon focus-within:shadow-[0_0_0_3px_var(--lagoon-soft)]"
          >
            <label htmlFor="composer" className="sr-only">
              {t('placeholder')}
            </label>
            <textarea
              ref={composerRef}
              id="composer"
              rows={1}
              className="max-h-42 min-h-10 flex-1 resize-none bg-transparent py-2 leading-snug outline-none placeholder:text-slate"
              placeholder={t('placeholder')}
              value={text}
              maxLength={MAX_LENGTH}
              onChange={(e) => onType(e.target.value)}
              onKeyDown={onKeyDown}
              autoComplete="off"
              aria-describedby="composer-hint"
            />
            <button
              type="submit"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-lagoon text-on-lagoon transition-colors hover:bg-lagoon-strong disabled:opacity-40"
              disabled={!text.trim() || sending}
              aria-label={t('send')}
            >
              <Icon name="send" size={19} />
            </button>
          </form>
          <p id="composer-hint" className="mt-1.5 flex justify-between gap-3 px-2 text-xs text-slate">
            <span className="hidden sm:inline">{t('enterHint')}</span>
            <span className="flex items-center gap-1">
              <Icon name="lock" size={12} />
              {t('privateHint')}
            </span>
            {text.length > MAX_LENGTH - 300 && (
              <span className={text.length >= MAX_LENGTH ? 'text-ember' : ''}>
                {text.length}/{MAX_LENGTH}
              </span>
            )}
          </p>
        </div>
      )}
      </div>
    </div>

      {/* Soft warning: confirm before sending something that might identify you */}
      <Dialog open={confirm !== null} onClose={() => setConfirm(null)} labelledBy="confirm-title">
        <span className="grid h-11 w-11 place-items-center rounded-2xl bg-sun-soft text-sun-ink">
          <Icon name="eyeOff" size={22} />
        </span>
        <h2 id="confirm-title" className="mt-4 text-xl font-semibold">
          {ts('confirm.title')}
        </h2>
        <ul className="mt-2 space-y-1">
          {(confirm ?? []).map((w) => (
            <li key={w}>{ts(`warnings.${w}`)}</li>
          ))}
        </ul>
        <p className="mt-3 text-slate">{ts('confirm.text')}</p>
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <button type="button" className="btn btn-quiet" onClick={() => send(true)}>
            {ts('confirm.send')}
          </button>
          <button type="button" className="btn btn-primary" onClick={() => setConfirm(null)}>
            {ts('confirm.edit')}
          </button>
        </div>
      </Dialog>

      <Dialog open={dialog === 'leave'} onClose={() => setDialog(null)} labelledBy="leave-title">
        <h2 id="leave-title" className="text-xl font-semibold">
          {t('leaveTitle')}
        </h2>
        <p className="mt-2 text-slate">{t('leaveText')}</p>
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <button type="button" className="btn btn-quiet" onClick={() => setDialog(null)}>
            {t('stay')}
          </button>
          <button type="button" className="btn btn-danger" onClick={leave}>
            {t('leaveConfirm')}
          </button>
        </div>
      </Dialog>

      <Dialog open={dialog === 'block'} onClose={() => setDialog(null)} labelledBy="block-title">
        <h2 id="block-title" className="text-xl font-semibold">
          {t('blockTitle', { handle: partnerName })}
        </h2>
        <p className="mt-2 text-slate">{t('blockText')}</p>
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <button type="button" className="btn btn-quiet" onClick={() => setDialog(null)}>
            {t('stay')}
          </button>
          <button type="button" className="btn btn-danger" onClick={blockPartner}>
            {t('blockConfirm')}
          </button>
        </div>
      </Dialog>

      <Dialog open={dialog === 'report'} onClose={() => setDialog(null)} labelledBy="report-title">
        <ReportForm
          chatId={chatId}
          partnerIsVolunteer={chat.partnerIsVolunteer}
          onCancel={() => setDialog(null)}
          onDone={(didBlock) => {
            setDialog(null);
            setChat((c) => (c ? { ...c, alreadyReported: true } : c));
            if (didBlock) router.push(`/chat/${chatId}/done?reported=1&blocked=1`);
          }}
        />
      </Dialog>
    </>
  );
}

function endedText(
  t: ReturnType<typeof useTranslations<'chat'>>,
  ended: { reason: ChatEndReason; byMe: boolean } | null,
  partnerName: string,
) {
  if (!ended) return t('ended.generic');
  if (ended.byMe) return t('ended.byMe');
  switch (ended.reason) {
    case 'left':
      return t('ended.left', { handle: partnerName });
    case 'blocked':
      return t('ended.blocked');
    case 'moderation':
      return t('ended.moderation');
    case 'account_deleted':
      return t('ended.accountDeleted');
    case 'expired':
      return t('ended.expired');
  }
}

