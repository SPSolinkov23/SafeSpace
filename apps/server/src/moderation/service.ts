/**
 * Moderation store. When a chat is reported or auto-flagged, the conversation
 * is copied into `moderation_snapshots` immediately (inside the same
 * transaction as the case), so it survives the chat's auto-deletion.
 * The copy is deleted when the case is closed or when `retain_until` passes.
 */
import type pg from 'pg';
import type { ReportReason } from '@safespace/shared';
import { config } from '../config';
import { one, query, tx } from '../db';
import { decrypt, decryptJson, encrypt, encryptJson } from '../lib/crypto';
import { HttpError } from '../lib/http';
import { blockPartner, endAllChatsFor, getChat, loadChatFor, loadMessages } from '../chat/service';
import { addNotice } from '../users/notices';
import { leaveQueue } from '../matching/queue';
import { computePriority, type CaseKind } from './priority';
import { banUserWithIp } from './actions';

export type CaseSource = 'report' | 'auto' | 'probation' | 'system';
export type { CaseKind } from './priority';

interface CaseRow {
  id: string;
  kind: CaseKind;
  chat_id: string | null;
  subject_user_id: string | null;
  against_volunteer: boolean;
  priority: number;
  reasons: string[];
  status: 'open' | 'closed';
  resolution: string | null;
  snapshot_purged_at: Date | null;
  retain_until: Date;
  created_at: Date;
  updated_at: Date;
  closed_at: Date | null;
}

/** Copy the whole conversation (encrypted) into the moderation store. */
async function captureSnapshot(client: pg.PoolClient, caseId: string, chatId: string): Promise<boolean> {
  const chat = await getChat(chatId, client);
  if (!chat) return false;
  const parts = await query<{ user_id: string; handle: string | null; role: string }>(
    `SELECT cp.user_id, p.handle, cp.role
       FROM chat_participants cp LEFT JOIN profiles p ON p.user_id = cp.user_id
      WHERE cp.chat_id = $1`,
    [chatId],
    client,
  );
  const messages = await loadMessages(chatId, client);
  const participants = parts.rows.map((p) => ({
    userId: p.user_id,
    handle: p.handle,
    role: p.role,
    isVolunteer: chat.volunteer_id === p.user_id,
  }));
  const transcript = messages.map((m) => ({ senderId: m.senderId, text: m.text, at: m.at.toISOString() }));
  await query(
    `INSERT INTO moderation_snapshots (case_id, participants, transcript_enc) VALUES ($1, $2, $3)
     ON CONFLICT (case_id) DO UPDATE SET captured_at = now(), participants = EXCLUDED.participants,
                                         transcript_enc = EXCLUDED.transcript_enc`,
    [caseId, JSON.stringify(participants), encryptJson(transcript)],
    client,
  );
  return true;
}

/**
 * Create (or add to) the open case for a chat, and snapshot the chat.
 * Returns the case id, or null if the chat no longer exists.
 */
export async function flagChat(input: {
  chatId: string;
  kind?: CaseKind;
  source: CaseSource;
  reasons: string[];
  subjectUserId: string | null;
  reporterId?: string | null;
  evidence?: string | null;
}): Promise<string | null> {
  const kind = input.kind ?? 'chat';
  return tx(async (client) => {
    const chat = await getChat(input.chatId, client);
    if (!chat) return null;

    await query(
      `INSERT INTO moderation_cases (kind, chat_id, subject_user_id, retain_until)
       VALUES ($1, $2, $3, now() + make_interval(days => $4))
       ON CONFLICT (chat_id, kind) WHERE status = 'open' AND chat_id IS NOT NULL DO NOTHING`,
      [kind, input.chatId, input.subjectUserId, config.moderation.maxRetentionDays],
      client,
    );
    const c = await one<CaseRow>(
      `SELECT * FROM moderation_cases WHERE chat_id = $1 AND kind = $2 AND status = 'open' FOR UPDATE`,
      [input.chatId, kind],
      client,
    );
    if (!c) return null;

    for (const [i, reason] of input.reasons.entries()) {
      await query(
        `INSERT INTO case_events (case_id, source, reason, reporter_id, reported_id, evidence_enc)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [c.id, input.source, reason, input.reporterId ?? null, input.subjectUserId, i === 0 && input.evidence ? encrypt(input.evidence) : null],
        client,
      );
    }

    const reasons = [...new Set([...c.reasons, ...input.reasons])];
    const againstVolunteer = c.against_volunteer || (input.subjectUserId !== null && input.subjectUserId === chat.volunteer_id);
    const count = await one<{ n: number }>(`SELECT count(*)::int AS n FROM case_events WHERE case_id = $1`, [c.id], client);
    const priority = computePriority({
      kind,
      againstVolunteer,
      reasons,
      eventCount: count?.n ?? 1,
    });
    await query(
      `UPDATE moderation_cases
          SET reasons = $2, priority = $3, against_volunteer = $4,
              subject_user_id = coalesce(subject_user_id, $5), updated_at = now()
        WHERE id = $1`,
      [c.id, reasons, priority, againstVolunteer, input.subjectUserId],
      client,
    );
    await captureSnapshot(client, c.id, input.chatId);
    return c.id;
  });
}

/** Called right before a chat is deleted: refresh the copy for any open case. */
export async function preserveEvidenceBeforeDelete(chatId: string): Promise<void> {
  const open = await query<{ id: string }>(`SELECT id FROM moderation_cases WHERE chat_id = $1 AND status = 'open'`, [chatId]);
  for (const c of open.rows) {
    await tx((client) => captureSnapshot(client, c.id, chatId));
  }
}

/* ────────────────────────────────────────────────────────────── reports ── */

export async function reportChat(
  chatId: string,
  reporterId: string,
  input: { reason: ReportReason; note?: string; block?: boolean },
): Promise<void> {
  const loaded = await loadChatFor(chatId, reporterId);
  if (!loaded) throw new HttpError(404, 'not_found');
  const reportedId = loaded.partner?.user_id ?? null;

  if (!loaded.me.reported_at) {
    await flagChat({
      chatId,
      source: 'report',
      reasons: [`report.${input.reason}`],
      subjectUserId: reportedId,
      reporterId,
      evidence: input.note?.trim() || null,
    });
    await query(`UPDATE chat_participants SET reported_at = now() WHERE chat_id = $1 AND user_id = $2`, [chatId, reporterId]);
    if (reportedId) await checkReportThreshold(reportedId, chatId);
  }
  if (input.block) await blockPartner(chatId, reporterId);
}

/**
 * Several different people reporting the same account → automatic temporary
 * suspension; many of them (IP_BAN_REPORTERS within IP_BAN_REPORT_WINDOW_DAYS)
 * → banned together with its IP.
 */
async function checkReportThreshold(userId: string, chatId: string): Promise<void> {
  const m = config.moderation;
  const many = await one<{ n: number }>(
    `SELECT count(DISTINCT reporter_id)::int AS n FROM case_events
      WHERE source = 'report' AND reported_id = $1 AND created_at > now() - make_interval(days => $2)`,
    [userId, m.ipBanReportWindowDays],
  );
  if ((many?.n ?? 0) >= m.ipBanReporters) {
    const user = await one<{ status: string }>(`SELECT status FROM users WHERE id = $1`, [userId]);
    if (user && user.status !== 'banned') {
      await flagChat({ chatId, source: 'system', reasons: ['auto.reportBan'], subjectUserId: userId });
      await banUserWithIp(userId, 'reports');
    }
    return;
  }
  const row = await one<{ n: number }>(
    `SELECT count(DISTINCT reporter_id)::int AS n FROM case_events
      WHERE source = 'report' AND reported_id = $1 AND created_at > now() - make_interval(days => $2)`,
    [userId, m.reportWindowDays],
  );
  if ((row?.n ?? 0) < m.reportSuspendThreshold) return;
  const suspended = await one<{ suspended_until: Date }>(
    `UPDATE users SET status = 'suspended', suspended_until = now() + make_interval(hours => $2)
      WHERE id = $1 AND status = 'active' RETURNING suspended_until`,
    [userId, m.autoSuspendHours],
  );
  if (!suspended) return;
  await addNotice(userId, 'suspension', suspended.suspended_until);
  await leaveQueue(userId);
  await endAllChatsFor(userId, 'moderation');
  await flagChat({ chatId, source: 'system', reasons: ['auto.reportThreshold'], subjectUserId: userId });
}

/* ────────────────────────────────────────────────────────────── admin ──── */

export async function listCases(status: 'open' | 'closed', limit = 100) {
  const res = await query(
    `SELECT c.id, c.kind, c.priority, c.reasons, c.against_volunteer, c.status,
            c.created_at, c.updated_at, c.closed_at, c.resolution, c.subject_user_id,
            p.handle AS subject_handle,
            (SELECT count(*)::int FROM case_events e WHERE e.case_id = c.id) AS event_count,
            EXISTS (SELECT 1 FROM moderation_snapshots s WHERE s.case_id = c.id) AS has_snapshot
       FROM moderation_cases c LEFT JOIN profiles p ON p.user_id = c.subject_user_id
      WHERE c.status = $1
      ORDER BY ${status === 'open' ? 'c.priority DESC, c.created_at ASC' : 'c.closed_at DESC'}
      LIMIT $2`,
    [status, limit],
  );
  return res.rows.map((r) => ({
    id: r.id,
    kind: r.kind,
    priority: r.priority,
    reasons: r.reasons,
    againstVolunteer: r.against_volunteer,
    status: r.status,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    closedAt: r.closed_at,
    resolution: r.resolution,
    subjectUserId: r.subject_user_id,
    subjectHandle: r.subject_handle,
    eventCount: r.event_count,
    hasSnapshot: r.has_snapshot,
  }));
}

export async function getCase(caseId: string) {
  const c = await one<CaseRow>(`SELECT * FROM moderation_cases WHERE id = $1`, [caseId]);
  if (!c) return null;
  const events = await query(
    `SELECT e.id, e.source, e.reason, e.created_at, e.reporter_id, e.reported_id,
            (e.evidence_enc IS NOT NULL) AS has_evidence,
            rp.handle AS reporter_handle, dp.handle AS reported_handle
       FROM case_events e
       LEFT JOIN profiles rp ON rp.user_id = e.reporter_id
       LEFT JOIN profiles dp ON dp.user_id = e.reported_id
      WHERE e.case_id = $1 ORDER BY e.id`,
    [caseId],
  );
  const snap = await one<{ participants: unknown; captured_at: Date }>(
    `SELECT participants, captured_at FROM moderation_snapshots WHERE case_id = $1`,
    [caseId],
  );
  const chatStillExists = c.chat_id ? Boolean(await getChat(c.chat_id)) : false;
  return {
    id: c.id,
    kind: c.kind,
    chatId: c.chat_id,
    chatStillExists,
    subjectUserId: c.subject_user_id,
    againstVolunteer: c.against_volunteer,
    priority: c.priority,
    reasons: c.reasons,
    status: c.status,
    resolution: c.resolution,
    retainUntil: c.retain_until,
    snapshotPurgedAt: c.snapshot_purged_at,
    createdAt: c.created_at,
    closedAt: c.closed_at,
    snapshot: snap ? { participants: snap.participants, capturedAt: snap.captured_at } : null,
    events: events.rows.map((e) => ({
      id: String(e.id),
      source: e.source,
      reason: e.reason,
      createdAt: e.created_at,
      reporterHandle: e.reporter_handle,
      reportedHandle: e.reported_handle,
      reportedUserId: e.reported_id,
      hasEvidence: e.has_evidence,
    })),
  };
}

/** Decrypts the transcript and evidence. The caller MUST audit-log this. */
export async function openCaseContent(caseId: string) {
  const snap = await one<{ transcript_enc: string; participants: Array<{ userId: string; handle: string | null }> }>(
    `SELECT transcript_enc, participants FROM moderation_snapshots WHERE case_id = $1`,
    [caseId],
  );
  const events = await query<{ id: string; evidence_enc: string | null }>(
    `SELECT id, evidence_enc FROM case_events WHERE case_id = $1 AND evidence_enc IS NOT NULL ORDER BY id`,
    [caseId],
  );
  const handles = new Map((snap?.participants ?? []).map((p) => [p.userId, p.handle]));
  const transcript = snap
    ? decryptJson<Array<{ senderId: string | null; text: string; at: string }>>(snap.transcript_enc).map((m) => ({
        sender: m.senderId ? handles.get(m.senderId) ?? null : null,
        senderId: m.senderId,
        text: m.text,
        at: m.at,
      }))
    : null;
  return {
    transcript,
    evidence: events.rows.map((e) => ({ eventId: String(e.id), text: decrypt(e.evidence_enc!) })),
  };
}

export async function closeCase(caseId: string, adminId: string, resolution: string): Promise<boolean> {
  return tx(async (client) => {
    const closed = await one(
      `UPDATE moderation_cases SET status = 'closed', resolution = $2, closed_at = now(), closed_by = $3, updated_at = now()
        WHERE id = $1 AND status = 'open' RETURNING id`,
      [caseId, resolution, adminId],
      client,
    );
    if (!closed) return false;
    // The review is over: the evidence copy goes.
    await query(`DELETE FROM moderation_snapshots WHERE case_id = $1`, [caseId], client);
    await query(`UPDATE case_events SET evidence_enc = NULL WHERE case_id = $1`, [caseId], client);
    return true;
  });
}

/** Hard retention limit, whichever comes first (run by the scheduler). */
export async function purgeExpiredEvidence(): Promise<number> {
  return tx(async (client) => {
    const expired = await query<{ id: string }>(
      `UPDATE moderation_cases SET snapshot_purged_at = now()
        WHERE retain_until <= now() AND snapshot_purged_at IS NULL RETURNING id`,
      [],
      client,
    );
    const ids = expired.rows.map((r) => r.id);
    if (ids.length) {
      await query(`DELETE FROM moderation_snapshots WHERE case_id = ANY($1::uuid[])`, [ids], client);
      await query(`UPDATE case_events SET evidence_enc = NULL WHERE case_id = ANY($1::uuid[])`, [ids], client);
    }
    return ids.length;
  });
}
