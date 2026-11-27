'use client';

import { useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import { REPORT_NOTE_MAX, REPORT_REASONS, type ReportReason } from '@safespace/shared';
import { api } from '@/lib/api';
import { useErrorText } from '@/lib/use-error';

export function ReportForm({
  chatId,
  partnerIsVolunteer,
  onDone,
  onCancel,
}: {
  chatId: string;
  partnerIsVolunteer: boolean;
  onDone: (blocked: boolean) => void;
  onCancel: () => void;
}) {
  const t = useTranslations('report');
  const errorText = useErrorText();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState('');
  const [block, setBlock] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reasons = REPORT_REASONS.filter((r) => r !== 'volunteer_conduct' || partnerIsVolunteer);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!reason) return;
    setBusy(true);
    setError(null);
    try {
      await api(`/chats/${chatId}/report`, { body: { reason, note: note.trim() || undefined, block } });
      onDone(block);
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit}>
      <h2 id="report-title" className="text-xl font-semibold">
        {t('title')}
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-slate">{t('explain')}</p>
      <fieldset className="mt-5">
        <legend className="label">{t('reasonLabel')}</legend>
        <div className="mt-1 space-y-1.5">
          {reasons.map((r) => (
            <label key={r} className="flex cursor-pointer items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-fog">
              <input type="radio" name="reason" className="h-4 w-4 accent-[var(--lagoon)]" checked={reason === r} onChange={() => setReason(r)} />
              {t(`reasons.${r}`)}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="mt-4">
        <label htmlFor="report-note" className="label">
          {t('noteLabel')}
        </label>
        <textarea id="report-note" className="input" maxLength={REPORT_NOTE_MAX} value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      <label className="mt-4 flex items-center gap-3">
        <input type="checkbox" className="h-5 w-5 accent-[var(--lagoon)]" checked={block} onChange={(e) => setBlock(e.target.checked)} />
        {t('alsoBlock')}
      </label>
      {error && (
        <p role="alert" className="notice notice-urgent mt-4">
          {error}
        </p>
      )}
      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <button type="button" className="btn btn-quiet" onClick={onCancel}>
          {t('cancel')}
        </button>
        <button type="submit" className="btn btn-danger" disabled={!reason || busy}>
          {t('submit')}
        </button>
      </div>
    </form>
  );
}
