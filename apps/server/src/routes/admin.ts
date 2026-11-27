/**
 * Admin API. Separate login (own cookie, SameSite=strict) with a password AND
 * a TOTP code. Every action — and every time an admin opens chat content —
 * is written to the append-only audit log.
 */
import { Router } from 'express';
import { z } from 'zod';
import { AGE_BRACKETS } from '@liberhack/shared';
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
import { closeCase, getCase, listCases, openCaseContent } from '../moderation/service';
import {
  banUser,
  changeAgeBracket,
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
  const row = await one<{ open: number; minors: number; volunteers: number; applications: number; oldest: Date | null }>(
    `SELECT
       (SELECT count(*)::int FROM moderation_cases WHERE status = 'open') AS open,
       (SELECT count(*)::int FROM moderation_cases WHERE status = 'open' AND involves_minor) AS minors,
       (SELECT count(*)::int FROM moderation_cases WHERE status = 'open' AND against_volunteer) AS volunteers,
       (SELECT count(*)::int FROM volunteer_applications WHERE status = 'awaiting_review') AS applications,
       (SELECT min(created_at) FROM moderation_cases WHERE status = 'open' AND kind = 'chat') AS oldest`,
  );
  res.json(row);
});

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
  z.object({ action: z.literal('unban') }),
  z.object({ action: z.literal('age_bracket'), bracket: z.enum(AGE_BRACKETS) }),
  z.object({ action: z.literal('volunteer_suspend') }),
  z.object({ action: z.literal('volunteer_revoke') }),
  z.object({ action: z.literal('volunteer_reinstate') }),
]);

const ADMIN_ONLY = new Set(['ban', 'unban', 'age_bracket', 'volunteer_revoke', 'volunteer_reinstate']);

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
    case 'unban':
      await unbanUser(id);
      await audit(req.admin!, 'user.unban', target);
      break;
    case 'age_bracket':
      await changeAgeBracket(id, body.bracket);
      await audit(req.admin!, 'user.change_age_bracket', target, { bracket: body.bracket });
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
