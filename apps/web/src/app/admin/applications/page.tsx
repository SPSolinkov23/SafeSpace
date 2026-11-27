'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import type { AvatarShape } from '@safespace/shared';
import { api } from '@/lib/api';
import { useErrorText } from '@/lib/use-error';
import { Avatar } from '@/components/Avatar';
import { useAdmin } from '../AdminShell';

interface Application {
  id: string;
  reference: string;
  userId: string;
  status: string;
  handle: string;
  avatar: { color: string; shape: AvatarShape };
  userStatus: string;
  quizAttempts: number;
  quizBestScore: number | null;
  quizPassedAt: string | null;
  modulesCompleted: string[];
  createdAt: string;
  decidedAt: string | null;
}

const METHODS = ['in_person', 'video_call', 'partner_organisation', 'other'] as const;

export default function ApplicationsPage() {
  const t = useTranslations('admin.applications');
  const format = useFormatter();
  const admin = useAdmin();
  const [status, setStatus] = useState('awaiting_review');
  const [apps, setApps] = useState<Application[] | null>(null);
  const [active, setActive] = useState<string | null>(null);

  const load = useCallback(() => {
    setApps(null);
    api<{ applications: Application[] }>(`/admin/applications?status=${status}`)
      .then((r) => setApps(r.applications))
      .catch(() => setApps([]));
  }, [status]);

  useEffect(load, [load]);

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="page-title">{t('title')}</h1>
          <p className="mt-2 max-w-prose text-slate">{t('intro')}</p>
        </div>
        <label className="flex items-center gap-2 text-sm">
          {t('show')}
          <select className="input h-9 min-h-9 w-auto py-1" value={status} onChange={(e) => setStatus(e.target.value)}>
            {['awaiting_review', 'training', 'approved', 'rejected'].map((s) => (
              <option key={s} value={s}>
                {t(`statuses.${s}`)}
              </option>
            ))}
          </select>
        </label>
      </div>

      {apps === null ? null : apps.length === 0 ? (
        <p className="surface mt-8 p-8 text-center text-slate">{t('empty')}</p>
      ) : (
        <ul className="mt-8 space-y-3">
          {apps.map((a) => (
            <li key={a.id} className="surface p-5">
              <div className="flex flex-wrap items-center gap-4">
                <Avatar avatar={a.avatar} size={40} />
                <div className="min-w-0 flex-1">
                  <Link href={`/admin/users/${a.userId}`} className="link font-semibold">
                    {a.handle}
                  </Link>
                  <p className="text-sm text-slate">
                    <span className="font-semibold text-ink">{t('code', { code: a.reference })}</span>, {t('quiz', { score: a.quizBestScore ?? 0, attempts: a.quizAttempts })},{' '}
                    {t('modules', { count: a.modulesCompleted.length })},{' '}
                    {format.dateTime(new Date(a.quizPassedAt ?? a.createdAt), { dateStyle: 'medium' })}
                  </p>
                </div>
                {a.status === 'awaiting_review' && admin?.role === 'admin' && active !== a.id && (
                  <button type="button" className="btn btn-quiet btn-small" onClick={() => setActive(a.id)}>
                    {t('review')}
                  </button>
                )}
                {a.status === 'awaiting_review' && admin?.role !== 'admin' && <span className="text-sm text-slate">{t('adminOnly')}</span>}
              </div>
              {active === a.id && <Decision app={a} onDone={() => { setActive(null); load(); }} />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Decision({ app, onDone }: { app: Application; onDone: () => void }) {
  const t = useTranslations('admin.applications');
  const errorText = useErrorText();
  const [legalName, setLegalName] = useState('');
  const [method, setMethod] = useState<(typeof METHODS)[number]>('video_call');
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  const approve = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api(`/admin/applications/${app.id}/approve`, { body: { legalName, verificationMethod: method, reference: reference || undefined } });
      onDone();
    } catch (err) {
      setError(errorText(err));
    }
  };

  const reject = async () => {
    setError(null);
    try {
      await api(`/admin/applications/${app.id}/reject`, { body: { note: note || undefined } });
      onDone();
    } catch (err) {
      setError(errorText(err));
    }
  };

  return (
    <div className="mt-5 border-t border-line pt-5">
      <p className="notice notice-warn text-sm">{t('verifyNote')}</p>
      <form onSubmit={approve} className="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={`name-${app.id}`} className="label">
            {t('legalName')}
          </label>
          <input id={`name-${app.id}`} className="input" value={legalName} onChange={(e) => setLegalName(e.target.value)} required minLength={2} />
        </div>
        <div>
          <label htmlFor={`method-${app.id}`} className="label">
            {t('method')}
          </label>
          <select id={`method-${app.id}`} className="input" value={method} onChange={(e) => setMethod(e.target.value as (typeof METHODS)[number])}>
            {METHODS.map((m) => (
              <option key={m} value={m}>
                {t(`methods.${m}`)}
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-2">
          <label htmlFor={`ref-${app.id}`} className="label">
            {t('reference')}
          </label>
          <input id={`ref-${app.id}`} className="input" value={reference} onChange={(e) => setReference(e.target.value)} maxLength={300} />
          <span className="hint">{t('referenceHint')}</span>
        </div>
        <div className="sm:col-span-2">
          <button type="submit" className="btn btn-primary" disabled={legalName.trim().length < 2}>
            {t('approve')}
          </button>
        </div>
      </form>
      <div className="mt-6 flex flex-wrap items-end gap-3 border-t border-line pt-5">
        <div className="min-w-60 flex-1">
          <label htmlFor={`note-${app.id}`} className="label">
            {t('rejectNote')}
          </label>
          <input id={`note-${app.id}`} className="input" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
        </div>
        <button type="button" className="btn btn-danger" onClick={reject}>
          {t('reject')}
        </button>
      </div>
      {error && (
        <p role="alert" className="notice notice-urgent mt-4">
          {error}
        </p>
      )}
    </div>
  );
}
