'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useFormatter, useTranslations } from 'next-intl';
import { api } from '@/lib/api';
import { useErrorText } from '@/lib/use-error';
import { Flags, PriorityPill, useReasonText } from '../../ReasonList';
import { Icon } from '@/components/Icon';
import { UserActions, type UserSummary } from '../../UserActions';

interface CaseDetail {
  id: string;
  kind: 'chat' | 'probation';
  chatId: string | null;
  chatStillExists: boolean;
  subjectUserId: string | null;
  involvesMinor: boolean;
  againstVolunteer: boolean;
  priority: number;
  reasons: string[];
  status: 'open' | 'closed';
  resolution: string | null;
  retainUntil: string;
  snapshotPurgedAt: string | null;
  createdAt: string;
  snapshot: { participants: Array<{ userId: string; handle: string | null; ageBracket: string; isVolunteer: boolean }>; capturedAt: string } | null;
  events: Array<{
    id: string;
    source: string;
    reason: string;
    createdAt: string;
    reporterHandle: string | null;
    reportedHandle: string | null;
    hasEvidence: boolean;
  }>;
}

interface Content {
  transcript: Array<{ sender: string; senderId: string | null; text: string; at: string }> | null;
  evidence: Array<{ eventId: string; text: string }>;
}

export default function CasePage() {
  const { id } = useParams<{ id: string }>();
  const t = useTranslations('admin.case');
  const format = useFormatter();
  const reasonText = useReasonText();
  const errorText = useErrorText();
  const router = useRouter();
  const [c, setCase] = useState<CaseDetail | null>(null);
  const [content, setContent] = useState<Content | null>(null);
  const [subject, setSubject] = useState<UserSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const detail = await api<CaseDetail>(`/admin/cases/${id}`);
      setCase(detail);
      if (detail.subjectUserId) setSubject(await api<UserSummary>(`/admin/users/${detail.subjectUserId}`));
    } catch (err) {
      setError(errorText(err));
    }
  }, [id, errorText]);

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const open = async () => {
    try {
      setContent(await api<Content>(`/admin/cases/${id}/open`, { method: 'POST' }));
    } catch (err) {
      setError(errorText(err));
    }
  };

  const close = async (resolution: 'dismissed' | 'actioned' | 'probation_ok') => {
    try {
      await api(`/admin/cases/${id}/close`, { body: { resolution } });
      router.push('/admin');
    } catch (err) {
      setError(errorText(err));
    }
  };

  if (!c) return error ? <p className="notice notice-urgent">{error}</p> : null;
  const dt = (iso: string) => format.dateTime(new Date(iso), { dateStyle: 'short', timeStyle: 'short' });

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_24rem]">
      <div className="min-w-0">
        <Link href="/admin" className="link text-sm">
          {t('back')}
        </Link>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <h1 className="page-title">{t(c.kind === 'probation' ? 'titleProbation' : 'title')}</h1>
          <PriorityPill priority={c.priority} />
        </div>
        <div className="mt-3">
          <Flags involvesMinor={c.involvesMinor} againstVolunteer={c.againstVolunteer} kind={c.kind} />
        </div>
        <p className="mt-3 flex flex-wrap gap-1.5">
          {c.reasons.map((r) => (
            <span key={r} className="rounded-lg bg-paper px-2.5 py-1 text-sm">
              {reasonText(r)}
            </span>
          ))}
        </p>
        <p className="mt-1 text-sm text-slate">
          {t('meta', { created: dt(c.createdAt), retain: dt(c.retainUntil) })}{' '}
          {c.chatStillExists ? t('chatExists') : t('chatDeleted')}
        </p>

        {c.snapshot && (
          <section className="mt-6">
            <h2 className="font-semibold">{t('participants')}</h2>
            <ul className="mt-2 space-y-1 text-sm">
              {c.snapshot.participants.map((p) => (
                <li key={p.userId}>
                  <Link href={`/admin/users/${p.userId}`} className="link">
                    {p.handle ?? t('deletedAccount')}
                  </Link>{' '}
                  <span className="text-slate">
                    {t(`brackets.${p.ageBracket}`)}
                    {p.isVolunteer && `, ${t('volunteerInChat')}`}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="mt-6">
          <h2 className="font-semibold">{t('events')}</h2>
          <ol className="mt-2 space-y-2 text-sm">
            {c.events.map((e) => (
              <li key={e.id} className="rounded-xl bg-paper px-3 py-2">
                <span className="font-medium">{reasonText(e.reason)}</span>{' '}
                <span className="text-slate">
                  {t(`sources.${e.source}`)}, {dt(e.createdAt)}
                  {e.reporterHandle && `, ${t('reportedBy', { handle: e.reporterHandle })}`}
                  {e.reportedHandle && `, ${t('about', { handle: e.reportedHandle })}`}
                </span>
              </li>
            ))}
          </ol>
        </section>

        <section className="mt-8">
          <h2 className="font-semibold">{t('conversation')}</h2>
          {c.snapshotPurgedAt ? (
            <p className="mt-2 text-slate">{t('purged')}</p>
          ) : !c.snapshot ? (
            <p className="mt-2 text-slate">{t('noSnapshot')}</p>
          ) : !content ? (
            <div className="mt-3">
              <button type="button" className="btn btn-quiet" onClick={open}>
                <Icon name="eyeOff" size={18} />
                {t('open')}
              </button>
              <p className="hint">{t('openNote')}</p>
            </div>
          ) : (
            <div className="mt-3 space-y-4">
              {content.evidence.length > 0 && (
                <div className="notice notice-warn text-sm">
                  <p className="font-semibold">{t('evidence')}</p>
                  {content.evidence.map((e) => (
                    <p key={e.eventId} className="mt-1 whitespace-pre-wrap">
                      “{e.text}”
                    </p>
                  ))}
                </div>
              )}
              <ol className="surface space-y-2.5 p-4 text-sm sm:p-5">
                {(content.transcript ?? []).map((m, i) => {
                  const firstSender = content.transcript?.[0]?.senderId;
                  const right = m.senderId !== firstSender;
                  const subject = m.senderId === c.subjectUserId;
                  return (
                    <li key={i} className={`flex ${right ? 'justify-end' : 'justify-start'}`}>
                      <div
                        className={`max-w-[80%] rounded-2xl px-3.5 py-2 ${right ? 'rounded-br-md' : 'rounded-bl-md'} ${
                          subject ? 'bg-ember-soft ring-1 ring-ember/40' : 'bg-fog'
                        }`}
                      >
                        <p className="text-xs text-slate">
                          <span className="font-semibold text-ink">{m.sender}</span> {dt(m.at)}
                        </p>
                        <p className="mt-0.5 whitespace-pre-wrap">{m.text}</p>
                      </div>
                    </li>
                  );
                })}
                {content.transcript?.length === 0 && <li className="text-slate">{t('emptyTranscript')}</li>}
              </ol>
              <p className="hint">{t('subjectMarked')}</p>
            </div>
          )}
        </section>
        {error && (
          <p role="alert" className="notice notice-urgent mt-6">
            {error}
          </p>
        )}
      </div>

      <aside className="space-y-6">
        {subject && (
          <div>
            <h2 className="mb-2 font-semibold">{t('subject')}</h2>
            <UserActions user={subject} caseId={c.id} onChange={setSubject} />
          </div>
        )}
        {c.status === 'open' ? (
          <section className="surface p-5">
            <h2 className="font-semibold">{t('closeTitle')}</h2>
            <p className="mt-1 text-sm text-slate">{t('closeNote')}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              {c.kind === 'probation' && (
                <button type="button" className="btn btn-primary btn-small" onClick={() => close('probation_ok')}>
                  {t('close.probation_ok')}
                </button>
              )}
              <button type="button" className="btn btn-quiet btn-small" onClick={() => close('dismissed')}>
                {t('close.dismissed')}
              </button>
              <button type="button" className="btn btn-quiet btn-small" onClick={() => close('actioned')}>
                {t('close.actioned')}
              </button>
            </div>
          </section>
        ) : (
          <p className="notice notice-calm">{t('closed', { resolution: c.resolution ?? '' })}</p>
        )}
      </aside>
    </div>
  );
}
