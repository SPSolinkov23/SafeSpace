/**
 * Admin API. Separate login (own cookie, SameSite=strict) with a password AND
 * a TOTP code. Every action — and every time an admin opens chat content —
 * is written to the append-only audit log.
 */
import { Router } from 'express';
import { z } from 'zod';
import { one, query } from '../db';
import { decrypt } from '../lib/crypto';
import { HttpError, parse, uuidParam } from '../lib/http';
import { burnVerifyTime, verifySecret } from '../lib/passwords';
import { verifyTotp } from '../lib/totp';
import { hitLimit, limitByIp } from '../lib/rate-limit';
import { ADMIN_COOKIE, clearCookie, setAdminCookie } from '../lib/cookies';
import { requireAdmin } from '../auth/middleware';
import { createAdminSession, destroyAdminSession } from '../auth/sessions';
import { audit } from '../audit';
import { redis } from '../redis';
import { closeCase, getCase, listCases, openCaseContent } from '../moderation/service';
import {
  banUser,
  banUserWithIp,
  suspendUser,
  unbanUser,
  unsuspendUser,
  userSummary,
  warnUser,
} from '../moderation/actions';
import { applicationReference, approveApplication, readIdentity, rejectApplication, setBadgeStatus } from '../volunteers/service';

export const adminRouter = Router();

/* ───────────────────────────────────────────────────────────── login ──── */

const loginSchema = z.object({
  username: z.string().trim().max(64),
  password: z.string().max(200),
  code: z.string().trim().max(10),
});

adminRouter.post('/login', limitByIp('admin-login', 10, 900), async (req, res) => {
  const body = parse(loginSchema, req.body);
  const perUser = await hitLimit('admin-login-user', body.username.toLowerCase(), 5, 900);
  if (!perUser.allowed) throw new HttpError(429, 'rate_limited', { retryAfter: perUser.retryAfterSeconds });

  const admin = await one<{ id: string; username: string; password_hash: string; totp_secret_enc: string; last_totp_step: string | null; disabled_at: Date | null }>(
    `SELECT id, username, password_hash, totp_secret_enc, last_totp_step, disabled_at FROM admins WHERE username = $1`,
    [body.username],
  );
  if (!admin || admin.disabled_at) {
    await burnVerifyTime(body.password);
    throw new HttpError(401, 'invalid_credentials');
  }
  const passwordOk = await verifySecret(admin.password_hash, body.password);
  const step = passwordOk ? verifyTotp(decrypt(admin.totp_secret_enc), body.code) : null;
  const replay = step !== null && admin.last_totp_step !== null && step <= Number(admin.last_totp_step);
  if (!passwordOk || step === null || replay) {
    await audit({ id: null, username: admin.username }, 'admin.login_failed', {}, { reason: passwordOk ? 'totp' : 'password' });
    throw new HttpError(401, 'invalid_credentials');
  }
  await query(`UPDATE admins SET last_totp_step = $2 WHERE id = $1`, [admin.id, step]);
  const token = await createAdminSession(admin.id);
  await audit({ id: admin.id, username: admin.username }, 'admin.login');
  setAdminCookie(res, token);
  res.json({ ok: true });
});

adminRouter.post('/logout', requireAdmin(), async (req, res) => {
  await audit(req.admin!, 'admin.logout');
  await destroyAdminSession(req.cookies?.[ADMIN_COOKIE]);
  clearCookie(res, ADMIN_COOKIE);
  res.json({ ok: true });
});

adminRouter.get('/me', requireAdmin(), (req, res) => {
  res.json({ username: req.admin!.username, role: req.admin!.role });
});

/* ───────────────────────────────────────────────────────────── queue ──── */

adminRouter.get('/summary', requireAdmin(), async (_req, res) => {
  const row = await one<{ open: number; volunteers: number; applications: number; oldest: Date | null }>(
    `SELECT
       (SELECT count(*)::int FROM moderation_cases WHERE status = 'open') AS open,
       (SELECT count(*)::int FROM moderation_cases WHERE status = 'open' AND against_volunteer) AS volunteers,
       (SELECT count(*)::int FROM volunteer_applications WHERE status = 'awaiting_review') AS applications,
       (SELECT min(created_at) FROM moderation_cases WHERE status = 'open' AND kind = 'chat') AS oldest`,
  );
  res.json(row);
});

/**
 * Open chats, as an overview only: who is in them (anonymous handles and
 * roles), when they started, activity, message count and safety flags.
 * Message text is never read here; reported or flagged chats are read
 * through their case. Viewing the list reveals who talks to whom, so it is
 * written to the audit log.
 */
adminRouter.get('/chats', requireAdmin(), async (req, res) => {
  const { rows } = await query<{
    id: string;
    kind: 'support' | 'mutual';
    created_at: Date;
    last_activity_at: Date;
    expires_at: Date;
    crisis: boolean;
    review_required: boolean;
    with_volunteer: boolean;
    reported: boolean;
    message_count: number;
    case_id: string | null;
    people: Array<{ userId: string; handle: string | null; color: string | null; shape: string | null; role: 'talker' | 'listener' | 'mutual'; left: boolean }>;
  }>(
    `SELECT c.id, c.kind, c.created_at, c.last_activity_at, c.expires_at,
            c.crisis_by IS NOT NULL AS crisis,
            c.review_required,
            c.volunteer_id IS NOT NULL AS with_volunteer,
            bool_or(cp.reported_at IS NOT NULL) AS reported,
            (SELECT count(*)::int FROM messages m WHERE m.chat_id = c.id) AS message_count,
            (SELECT mc.id FROM moderation_cases mc WHERE mc.chat_id = c.id AND mc.status = 'open' LIMIT 1) AS case_id,
            json_agg(json_build_object(
              'userId', cp.user_id, 'handle', p.handle, 'color', p.avatar_color, 'shape', p.avatar_shape,
              'role', cp.role, 'left', cp.left_at IS NOT NULL
            ) ORDER BY cp.role) AS people
       FROM chats c
       JOIN chat_participants cp ON cp.chat_id = c.id
       LEFT JOIN profiles p ON p.user_id = cp.user_id
      WHERE c.status = 'active' AND c.expires_at > now()
      GROUP BY c.id
      ORDER BY c.last_activity_at DESC
      LIMIT 200`,
  );
  // The page refreshes itself, so record the view at most once per admin every 10 minutes.
  const first = await redis.set(`audit-once:chats.view_open:${req.admin!.id}`, '1', 'EX', 600, 'NX');
  if (first) await audit(req.admin!, 'chats.view_open', {}, { count: rows.length });
  res.json({
    chats: rows.map((r) => ({
      id: r.id,
      kind: r.kind,
      createdAt: r.created_at,
      lastActivityAt: r.last_activity_at,
      expiresAt: r.expires_at,
      crisis: r.crisis,
      probation: r.review_required,
      withVolunteer: r.with_volunteer,
      reported: r.reported,
      messageCount: r.message_count,
      caseId: r.case_id,
      people: r.people,
    })),
  });
});

/**
 * Read the messages of an open chat. POST because it has a side effect: EVERY
 * read is written to the audit log (no de-duplication). Users are told in the
 * chat rules, terms and privacy policy that moderators can read conversations.
 */
adminRouter.post('/chats/:id/messages', requireAdmin(), async (req, res) => {
  const id = parse(uuidParam, req.params.id);
  const chat = await one<{ id: string; kind: 'support' | 'mutual'; created_at: Date }>(
    `SELECT id, kind, created_at FROM chats WHERE id = $1 AND status = 'active' AND expires_at > now()`,
    [id],
  );
  if (!chat) throw new HttpError(404, 'not_found');
  const { rows: people } = await query<{ user_id: string; handle: string | null; color: string | null; shape: string | null; role: 'talker' | 'listener' | 'mutual' }>(
    `SELECT cp.user_id, p.handle, p.avatar_color AS color, p.avatar_shape AS shape, cp.role
       FROM chat_participants cp LEFT JOIN profiles p ON p.user_id = cp.user_id
      WHERE cp.chat_id = $1 ORDER BY cp.role`,
    [id],
  );
  const { rows: messages } = await query<{ id: string; sender_id: string | null; body_enc: string; created_at: Date }>(
    `SELECT id, sender_id, body_enc, created_at FROM messages WHERE chat_id = $1 ORDER BY id`,
    [id],
  );
  await audit(req.admin!, 'chats.read', { type: 'chat', id }, { messages: messages.length });
  res.json({
    id: chat.id,
    kind: chat.kind,
    createdAt: chat.created_at,
    people: people.map((p) => ({ userId: p.user_id, handle: p.handle, color: p.color, shape: p.shape, role: p.role })),
    messages: messages.map((m) => ({ id: String(m.id), senderId: m.sender_id, text: readable(m.body_enc), at: m.created_at })),
  });
});

/** Message text, or empty if a record cannot be decrypted (same as the chat itself). */
function readable(value: string): string {
  try {
    return decrypt(value);
  } catch {
    return '';
  }
}

adminRouter.get('/cases', requireAdmin(), async (req, res) => {
  const status = req.query.status === 'closed' ? 'closed' : 'open';
  res.json({ cases: await listCases(status) });
});

adminRouter.get('/cases/:id', requireAdmin(), async (req, res) => {
  const id = parse(uuidParam, req.params.id);
  const c = await getCase(id);
  if (!c) throw new HttpError(404, 'not_found');
  await audit(req.admin!, 'case.view', { type: 'case', id });
  res.json(c);
});

// POST because it has a side effect: the access is written to the audit log.
adminRouter.post('/cases/:id/open', requireAdmin(), async (req, res) => {
  const id = parse(uuidParam, req.params.id);
  const c = await getCase(id);
  if (!c) throw new HttpError(404, 'not_found');
  await audit(req.admin!, 'case.open_chat', { type: 'case', id }, { chatId: c.chatId });
  res.json(await openCaseContent(id));
});

adminRouter.post('/cases/:id/close', requireAdmin(), async (req, res) => {
  const id = parse(uuidParam, req.params.id);
  const { resolution } = parse(z.object({ resolution: z.enum(['dismissed', 'actioned', 'probation_ok']) }), req.body);
  if (!(await closeCase(id, req.admin!.id, resolution))) throw new HttpError(404, 'not_found');
  await audit(req.admin!, 'case.close', { type: 'case', id }, { resolution });
  res.json({ ok: true });
});

/* ───────────────────────────────────────────────────────────── users ──── */

adminRouter.get('/users/:id', requireAdmin(), async (req, res) => {
  const id = parse(uuidParam, req.params.id);
  const summary = await userSummary(id);
  if (!summary) throw new HttpError(404, 'not_found');
  await audit(req.admin!, 'user.view', { type: 'user', id });
  res.json(summary);
});

const actionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('warn'), caseId: z.string().uuid().optional() }),
  z.object({ action: z.literal('suspend'), days: z.number().int().min(1).max(365), caseId: z.string().uuid().optional() }),
  z.object({ action: z.literal('unsuspend') }),
  z.object({ action: z.literal('ban'), caseId: z.string().uuid().optional() }),
  z.object({ action: z.literal('ban_ip'), caseId: z.string().uuid().optional() }),
  z.object({ action: z.literal('unban') }),
  z.object({ action: z.literal('volunteer_suspend') }),
  z.object({ action: z.literal('volunteer_revoke') }),
  z.object({ action: z.literal('volunteer_reinstate') }),
]);

const ADMIN_ONLY = new Set(['ban', 'ban_ip', 'unban', 'volunteer_revoke', 'volunteer_reinstate']);

adminRouter.post('/users/:id/actions', requireAdmin(), async (req, res) => {
  const id = parse(uuidParam, req.params.id);
  const body = parse(actionSchema, req.body);
  if (ADMIN_ONLY.has(body.action) && req.admin!.role !== 'admin') throw new HttpError(403, 'forbidden');
  const target = { type: 'user', id };
  const caseId = 'caseId' in body ? body.caseId ?? null : null;

  switch (body.action) {
    case 'warn':
      await warnUser(id);
      await audit(req.admin!, 'user.warn', target, { caseId });
      break;
    case 'suspend': {
      const until = await suspendUser(id, body.days);
      await audit(req.admin!, 'user.suspend', target, { caseId, days: body.days, until });
      break;
    }
    case 'unsuspend':
      await unsuspendUser(id);
      await audit(req.admin!, 'user.unsuspend', target);
      break;
    case 'ban':
      await banUser(id);
      await audit(req.admin!, 'user.ban', target, { caseId });
      break;
    case 'ban_ip': {
      const ips = await banUserWithIp(id, 'moderator');
      await audit(req.admin!, 'user.ban_ip', target, { caseId, ips });
      break;
    }
    case 'unban':
      await unbanUser(id);
      await audit(req.admin!, 'user.unban', target);
      break;
    case 'volunteer_suspend':
      if (!(await setBadgeStatus(id, 'suspended'))) throw new HttpError(404, 'not_volunteer');
      await audit(req.admin!, 'volunteer.suspend', target);
      break;
    case 'volunteer_revoke':
      if (!(await setBadgeStatus(id, 'revoked'))) throw new HttpError(404, 'not_volunteer');
      await audit(req.admin!, 'volunteer.revoke', target);
      break;
    case 'volunteer_reinstate':
      if (!(await setBadgeStatus(id, 'active'))) throw new HttpError(404, 'not_volunteer');
      await audit(req.admin!, 'volunteer.reinstate', target);
      break;
  }
  res.json(await userSummary(id));
});

adminRouter.get('/users/:id/identity', requireAdmin('admin'), async (req, res) => {
  const id = parse(uuidParam, req.params.id);
  const identity = await readIdentity(id);
  await audit(req.admin!, 'volunteer.view_identity', { type: 'user', id }, { found: Boolean(identity) });
  if (!identity) throw new HttpError(404, 'not_found');
  res.json(identity);
});

/* ───────────────────────────────────────────────────────────── volunteers ─ */

adminRouter.get('/applications', requireAdmin(), async (req, res) => {
  const status = ['training', 'awaiting_review', 'approved', 'rejected'].includes(String(req.query.status))
    ? String(req.query.status)
    : 'awaiting_review';
  const rows = await query(
    `SELECT a.id, a.status, a.quiz_attempts, a.quiz_best_score, a.quiz_passed_at, a.modules_completed,
            a.created_at, a.decided_at, p.handle, p.avatar_color, p.avatar_shape, u.id AS user_id, u.status AS user_status
       FROM volunteer_applications a JOIN users u ON u.id = a.user_id JOIN profiles p ON p.user_id = a.user_id
      WHERE a.status = $1 ORDER BY coalesce(a.quiz_passed_at, a.created_at) ASC LIMIT 200`,
    [status],
  );
  res.json({
    applications: rows.rows.map((r) => ({
      id: r.id,
      reference: applicationReference(r.id),
      userId: r.user_id,
      status: r.status,
      handle: r.handle,
      avatar: { color: r.avatar_color, shape: r.avatar_shape },
      userStatus: r.user_status,
      quizAttempts: r.quiz_attempts,
      quizBestScore: r.quiz_best_score,
      quizPassedAt: r.quiz_passed_at,
      modulesCompleted: r.modules_completed,
      createdAt: r.created_at,
      decidedAt: r.decided_at,
    })),
  });
});

const approveSchema = z.object({
  legalName: z.string().trim().min(2).max(200),
  verificationMethod: z.enum(['in_person', 'video_call', 'partner_organisation', 'other']),
  reference: z.string().trim().max(300).optional(),
});

adminRouter.post('/applications/:id/approve', requireAdmin('admin'), async (req, res) => {
  const id = parse(uuidParam, req.params.id);
  await approveApplication(req.admin!, id, parse(approveSchema, req.body));
  res.json({ ok: true });
});

adminRouter.post('/applications/:id/reject', requireAdmin('admin'), async (req, res) => {
  const id = parse(uuidParam, req.params.id);
  const { note } = parse(z.object({ note: z.string().trim().max(500).optional() }), req.body);
  await rejectApplication(req.admin!, id, note ?? null);
  res.json({ ok: true });
});

/* ───────────────────────────────────────────────────────────── audit ──── */

adminRouter.get('/audit', requireAdmin(), async (req, res) => {
  const before = Number(req.query.before) || null;
  const rows = await query(
    `SELECT id, admin_name, action, target_type, target_id, details, created_at
       FROM admin_audit_log WHERE ($1::bigint IS NULL OR id < $1) ORDER BY id DESC LIMIT 100`,
    [before],
  );
  res.json({
    entries: rows.rows.map((r) => ({
      id: String(r.id),
      admin: r.admin_name,
      action: r.action,
      targetType: r.target_type,
      targetId: r.target_id,
      details: r.details,
      at: r.created_at,
    })),
  });
});
