import type { ApplicationState, VolunteerState } from '@liberhack/shared';
import type { AuthAdmin, AuthUser } from '../auth/sessions';
import { config } from '../config';
import { one, query, tx } from '../db';
import { decryptJson, encryptJson, hmac } from '../lib/crypto';
import { HttpError } from '../lib/http';
import { redis } from '../redis';
import { emitToUser } from '../realtime/emit';
import { addNotice } from '../users/notices';
import { audit } from '../audit';
import { keys } from '../matching/keys';
import { flagChat } from '../moderation/service';
import { endChat, type ChatRow } from '../chat/service';
import { QUIZ, TRAINING_MODULES, gradeQuiz, isTrainingModule } from './training';

interface VolunteerRow {
  status: VolunteerState['status'];
  probation_remaining: number;
  daily_cap_minutes: number;
}

export async function usedSecondsToday(userId: string): Promise<number> {
  const row = await one<{ seconds: number }>(
    `SELECT seconds FROM volunteer_usage WHERE user_id = $1 AND day = current_date`,
    [userId],
  );
  return row?.seconds ?? 0;
}

export async function getVolunteerState(userId: string): Promise<VolunteerState | null> {
  const row = await one<VolunteerRow>(
    `SELECT status, probation_remaining, daily_cap_minutes FROM volunteers WHERE user_id = $1`,
    [userId],
  );
  if (!row) return null;
  const [used, available] = await Promise.all([usedSecondsToday(userId), redis.sismember(keys.availableVolunteers, userId)]);
  return {
    status: row.status,
    probationRemaining: row.probation_remaining,
    dailyCapMinutes: row.daily_cap_minutes,
    maxDailyCapMinutes: config.volunteers.maxDailyCapMinutes,
    usedMinutesToday: Math.floor(used / 60),
    available: available === 1,
  };
}

/* ─────────────────────────────────────────────────── application & quiz ── */

interface ApplicationRow {
  id: string;
  user_id: string;
  status: ApplicationState['status'];
  modules_completed: string[];
  quiz_attempts: number;
  quiz_best_score: number | null;
  quiz_passed_at: Date | null;
  last_attempt_at: Date | null;
}

async function latestApplication(userId: string): Promise<ApplicationRow | null> {
  return one<ApplicationRow>(
    `SELECT * FROM volunteer_applications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1`,
    [userId],
  );
}

/** Short, quotable code for an application (first 8 hex digits of its id). */
export function applicationReference(id: string): string {
  return id.replace(/-/g, '').slice(0, 8).toUpperCase();
}

function retryAt(app: ApplicationRow): Date | null {
  if (app.status !== 'training' || !app.last_attempt_at || app.quiz_passed_at) return null;
  const at = new Date(app.last_attempt_at.getTime() + config.volunteers.quizRetryCooldownMinutes * 60_000);
  return at.getTime() > Date.now() ? at : null;
}

export async function getApplicationState(userId: string): Promise<ApplicationState | null> {
  const app = await latestApplication(userId);
  if (!app) return null;
  return {
    status: app.status,
    reference: applicationReference(app.id),
    modulesCompleted: app.modules_completed,
    quizAttempts: app.quiz_attempts,
    quizBestScore: app.quiz_best_score,
    quizPassed: app.quiz_passed_at !== null,
    retryAvailableAt: retryAt(app)?.toISOString() ?? null,
  };
}

export async function startApplication(user: AuthUser): Promise<void> {
  if (user.ageBracket !== 'adult') throw new HttpError(403, 'adult_only');
  const vol = await one<{ status: string }>(`SELECT status FROM volunteers WHERE user_id = $1`, [user.id]);
  if (vol?.status === 'revoked') throw new HttpError(403, 'forbidden');
  if (vol) throw new HttpError(409, 'already_volunteer');
  const open = await one(
    `SELECT 1 FROM volunteer_applications WHERE user_id = $1 AND status IN ('training', 'awaiting_review')`,
    [user.id],
  );
  if (open) throw new HttpError(409, 'application_exists');
  // A verified badge must survive a cleared browser, so volunteers need an access key.
  const key = await one<{ has_key: boolean }>(`SELECT access_key_hash IS NOT NULL AS has_key FROM users WHERE id = $1`, [user.id]);
  if (!key?.has_key) throw new HttpError(409, 'access_key_required');
  await query(`INSERT INTO volunteer_applications (user_id) VALUES ($1)`, [user.id]);
}

async function openTrainingApplication(userId: string): Promise<ApplicationRow> {
  const app = await latestApplication(userId);
  if (!app || app.status !== 'training') throw new HttpError(409, 'training_incomplete');
  return app;
}

export async function completeModule(userId: string, moduleId: string): Promise<void> {
  if (!isTrainingModule(moduleId)) throw new HttpError(404, 'not_found');
  const app = await openTrainingApplication(userId);
  await query(
    `UPDATE volunteer_applications
        SET modules_completed = ARRAY(SELECT DISTINCT unnest(modules_completed || ARRAY[$2]::text[]))
      WHERE id = $1`,
    [app.id, moduleId],
  );
}

export async function submitQuiz(userId: string, answers: number[]) {
  const app = await openTrainingApplication(userId);
  if (!TRAINING_MODULES.every((m) => app.modules_completed.includes(m))) throw new HttpError(409, 'training_incomplete');
  const wait = retryAt(app);
  if (wait) throw new HttpError(429, 'quiz_cooldown', { retryAt: wait.toISOString() });
  if (answers.length !== QUIZ.length) throw new HttpError(400, 'validation');

  const { score, wrong } = gradeQuiz(answers);
  const passed = score >= config.volunteers.quizPassPercent;
  await query(
    `UPDATE volunteer_applications
        SET quiz_attempts = quiz_attempts + 1,
            quiz_best_score = greatest(coalesce(quiz_best_score, 0), $2),
            last_attempt_at = now(),
            quiz_passed_at = CASE WHEN $3 THEN now() ELSE quiz_passed_at END,
            status = CASE WHEN $3 THEN 'awaiting_review'::application_status ELSE status END
      WHERE id = $1`,
    [app.id, score, passed],
  );
  return { score, passed, wrong, passPercent: config.volunteers.quizPassPercent };
}

/* ─────────────────────────────────────────────────── availability & caps ── */

export async function setDailyCap(userId: string, minutes: number): Promise<VolunteerState> {
  const capped = Math.min(Math.max(15, Math.round(minutes)), config.volunteers.maxDailyCapMinutes);
  const res = await query(`UPDATE volunteers SET daily_cap_minutes = $2, updated_at = now() WHERE user_id = $1`, [userId, capped]);
  if (!res.rowCount) throw new HttpError(403, 'not_volunteer');
  const state = (await getVolunteerState(userId))!;
  emitToUser(userId, 'volunteer:state', state);
  return state;
}

export async function setAvailability(userId: string, available: boolean): Promise<VolunteerState> {
  if (!available) {
    await redis.srem(keys.availableVolunteers, userId);
    const state = await getVolunteerState(userId);
    if (!state) throw new HttpError(403, 'not_volunteer');
    return state;
  }
  const row = await one<{ status: string; user_status: string }>(
    `SELECT v.status, u.status AS user_status FROM volunteers v JOIN users u ON u.id = v.user_id WHERE v.user_id = $1`,
    [userId],
  );
  if (!row || (row.status !== 'probation' && row.status !== 'active')) throw new HttpError(403, 'not_volunteer');
  if (row.user_status !== 'active') throw new HttpError(403, 'account_suspended');
  const state = (await getVolunteerState(userId))!;
  if (state.usedMinutesToday >= state.dailyCapMinutes) throw new HttpError(403, 'volunteer_cap_reached');
  await redis.sadd(keys.availableVolunteers, userId);
  return { ...state, available: true };
}

/**
 * Bookkeeping when a volunteer chat ends: daily usage, probation count, and a
 * review copy of the chat while the volunteer is on probation.
 */
export async function finalizeVolunteerChat(chat: ChatRow): Promise<void> {
  const volunteerId = chat.volunteer_id;
  if (!volunteerId) return;
  const end = chat.ended_at ?? new Date();
  const seconds = Math.max(0, Math.round((end.getTime() - chat.created_at.getTime()) / 1000));
  await query(
    `INSERT INTO volunteer_usage (user_id, day, seconds) VALUES ($1, current_date, $2)
     ON CONFLICT (user_id, day) DO UPDATE SET seconds = volunteer_usage.seconds + EXCLUDED.seconds`,
    [volunteerId, seconds],
  );

  const msgs = await one<{ n: number }>(`SELECT count(*)::int AS n FROM messages WHERE chat_id = $1`, [chat.id]);
  if (chat.review_required && (msgs?.n ?? 0) > 0) {
    await flagChat({ chatId: chat.id, kind: 'probation', source: 'probation', reasons: ['probation.review'], subjectUserId: volunteerId });
    await query(
      `UPDATE volunteers
          SET probation_remaining = greatest(probation_remaining - 1, 0),
              status = CASE WHEN status = 'probation' AND probation_remaining <= 1 THEN 'active'::volunteer_status ELSE status END,
              updated_at = now()
        WHERE user_id = $1`,
      [volunteerId],
    );
  }

  const state = await getVolunteerState(volunteerId);
  if (!state) return;
  if (state.available && state.usedMinutesToday >= state.dailyCapMinutes) {
    await redis.srem(keys.availableVolunteers, volunteerId);
    state.available = false;
  }
  emitToUser(volunteerId, 'volunteer:state', state);
}

/* ─────────────────────────────────────────────────── admin decisions ───── */

export interface VerifiedIdentity {
  legalName: string;
  verificationMethod: string;
  reference?: string;
}

const identityLink = (userId: string) => hmac(config.keys.identityHmac, userId);

export async function approveApplication(admin: AuthAdmin, applicationId: string, identity: VerifiedIdentity): Promise<void> {
  const userId = await tx(async (client) => {
    const app = await one<{ user_id: string; status: string }>(
      `SELECT user_id, status FROM volunteer_applications WHERE id = $1 FOR UPDATE`,
      [applicationId],
      client,
    );
    if (!app) throw new HttpError(404, 'not_found');
    if (app.status !== 'awaiting_review') throw new HttpError(409, 'validation');
    const user = await one<{ age_bracket: string; status: string }>(`SELECT age_bracket, status FROM users WHERE id = $1`, [app.user_id], client);
    if (!user || user.age_bracket !== 'adult') throw new HttpError(400, 'adult_only');

    await query(
      `INSERT INTO restricted.volunteer_identities (subject_hmac, identity_enc, verified_by) VALUES ($1, $2, $3)
       ON CONFLICT (subject_hmac) DO UPDATE SET identity_enc = EXCLUDED.identity_enc, verified_by = EXCLUDED.verified_by, verified_at = now()`,
      [identityLink(app.user_id), encryptJson({ ...identity, verifiedAt: new Date().toISOString() }, config.keys.identity), admin.id],
      client,
    );
    const probation = config.volunteers.probationChats;
    await query(
      `INSERT INTO volunteers (user_id, status, probation_remaining, daily_cap_minutes, approved_by)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (user_id) DO UPDATE SET status = EXCLUDED.status, probation_remaining = EXCLUDED.probation_remaining,
                                           approved_by = EXCLUDED.approved_by, approved_at = now(), updated_at = now()`,
      [app.user_id, probation > 0 ? 'probation' : 'active', probation, config.volunteers.defaultDailyCapMinutes, admin.id],
      client,
    );
    await query(
      `UPDATE volunteer_applications SET status = 'approved', decided_by = $2, decided_at = now() WHERE id = $1`,
      [applicationId, admin.id],
      client,
    );
    await audit(admin, 'application.approve', { type: 'application', id: applicationId }, { verificationMethod: identity.verificationMethod }, client);
    return app.user_id;
  });
  await addNotice(userId, 'volunteer_approved');
}

export async function rejectApplication(admin: AuthAdmin, applicationId: string, note: string | null): Promise<void> {
  const app = await one<{ user_id: string }>(
    `UPDATE volunteer_applications SET status = 'rejected', decided_by = $2, decided_at = now(), decision_note = $3
      WHERE id = $1 AND status IN ('training', 'awaiting_review') RETURNING user_id`,
    [applicationId, admin.id, note],
  );
  if (!app) throw new HttpError(404, 'not_found');
  await audit(admin, 'application.reject', { type: 'application', id: applicationId });
  await addNotice(app.user_id, 'volunteer_rejected');
}

/** Suspend / revoke / reinstate the badge. Takes effect immediately. */
export async function setBadgeStatus(userId: string, status: 'suspended' | 'revoked' | 'active'): Promise<boolean> {
  const res = await query(`UPDATE volunteers SET status = $2, updated_at = now() WHERE user_id = $1`, [userId, status]);
  if (!res.rowCount) return false;
  if (status !== 'active') {
    await redis.srem(keys.availableVolunteers, userId);
    // End any chat in which this person is currently acting as the volunteer.
    const chats = await query<{ id: string }>(`SELECT id FROM chats WHERE volunteer_id = $1 AND status = 'active'`, [userId]);
    for (const c of chats.rows) await endChat(c.id, 'moderation', null);
    await addNotice(userId, status === 'revoked' ? 'volunteer_revoked' : 'volunteer_suspended');
  }
  const state = await getVolunteerState(userId);
  if (state) emitToUser(userId, 'volunteer:state', state);
  return true;
}

export async function readIdentity(userId: string): Promise<(VerifiedIdentity & { verifiedAt: string }) | null> {
  const row = await one<{ identity_enc: string }>(
    `SELECT identity_enc FROM restricted.volunteer_identities WHERE subject_hmac = $1`,
    [identityLink(userId)],
  );
  return row ? decryptJson(row.identity_enc, config.keys.identity) : null;
}

export async function deleteIdentity(userId: string): Promise<void> {
  await query(`DELETE FROM restricted.volunteer_identities WHERE subject_hmac = $1`, [identityLink(userId)]);
}
