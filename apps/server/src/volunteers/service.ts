import type { ApplicationState, NoticeKind, QuizSet, VolunteerState } from '@safespace/shared';
import type { AuthAdmin, AuthUser } from '../auth/sessions';
import { config } from '../config';
import { one, query, tx, type Db } from '../db';
import { decryptJson, encryptJson, hmac } from '../lib/crypto';
import { HttpError } from '../lib/http';
import { emitToUser } from '../realtime/emit';
import { addNotice } from '../users/notices';
import { audit } from '../audit';
import { flagChat } from '../moderation/service';
import { endChat, type ChatRow } from '../chat/service';
import { QUIZZES, TRAINING_MODULES, gradeQuiz, isTrainingModule } from './training';
import { failsRatingRule } from './rating-rule';
import { strikeStanding, type StrikeStanding } from './strikes';

interface VolunteerRow {
  status: VolunteerState['status'];
  probation_remaining: number;
  rating_sum: number;
  rating_count: number;
  strikes: number;
  last_strike_at: Date | null;
}

const STRIKE_RULES = { maxStrikes: config.volunteers.maxStrikes, waitDays: config.volunteers.strikeWaitDays };

/** Where someone stands with their strikes right now. */
function standingOf(row: Pick<VolunteerRow, 'strikes' | 'last_strike_at'>): StrikeStanding {
  return strikeStanding(row.strikes, row.last_strike_at, new Date(), STRIKE_RULES);
}

/** The pass mark for a quiz set: the harder quiz has its own, higher one. */
export function passPercentFor(set: QuizSet): number {
  return set === 'hard' ? config.volunteers.hardQuizPassPercent : config.volunteers.quizPassPercent;
}

export async function getVolunteerState(userId: string): Promise<VolunteerState | null> {
  const row = await one<VolunteerRow>(
    `SELECT status, probation_remaining, rating_sum, rating_count, strikes, last_strike_at FROM volunteers WHERE user_id = $1`,
    [userId],
  );
  if (!row) return null;
  const standing = row.status === 'revoked' ? standingOf(row) : null;
  return {
    status: row.status,
    probationRemaining: row.probation_remaining,
    // Hidden until there are enough ratings (the same threshold the downgrade rule uses).
    ratingAverage: row.rating_count >= config.volunteers.minRatings ? Math.round((row.rating_sum / row.rating_count) * 10) / 10 : null,
    ratingCount: row.rating_count,
    minRatings: config.volunteers.minRatings,
    minAverageRating: config.volunteers.minAverageRating,
    strikes: row.strikes,
    maxStrikes: config.volunteers.maxStrikes,
    banned: row.strikes >= config.volunteers.maxStrikes,
    reapplyAt: standing?.reapplyAt?.toISOString() ?? null,
    retakeQuiz: standing?.quiz ?? null,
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
  quiz: QuizSet;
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
    quiz: app.quiz,
  };
}

/**
 * Start the course, or, for someone whose badge was removed, the retake quiz
 * their strikes call for (the course pages count as read, to revisit freely).
 */
export async function startApplication(user: AuthUser): Promise<void> {
  const vol = await one<Pick<VolunteerRow, 'status' | 'strikes' | 'last_strike_at'>>(
    `SELECT status, strikes, last_strike_at FROM volunteers WHERE user_id = $1`,
    [user.id],
  );
  if (vol && vol.status !== 'revoked') throw new HttpError(409, 'already_volunteer');
  let quiz: QuizSet = 'standard';
  if (vol) {
    // A removed badge always counts as at least one strike.
    const standing = standingOf({ strikes: Math.max(1, vol.strikes), last_strike_at: vol.last_strike_at });
    if (standing.banned) throw new HttpError(403, 'volunteer_banned');
    if (standing.reapplyAt) throw new HttpError(429, 'volunteer_strike_wait', { retryAt: standing.reapplyAt.toISOString() });
    quiz = standing.quiz ?? 'retake';
  }
  const open = await one(
    `SELECT 1 FROM volunteer_applications WHERE user_id = $1 AND status IN ('training', 'awaiting_review')`,
    [user.id],
  );
  if (open) throw new HttpError(409, 'application_exists');
  // A verified badge must survive a cleared browser, so volunteers need an access key.
  const key = await one<{ has_key: boolean }>(`SELECT access_key_hash IS NOT NULL AS has_key FROM users WHERE id = $1`, [user.id]);
  if (!key?.has_key) throw new HttpError(409, 'access_key_required');
  await query(`INSERT INTO volunteer_applications (user_id, quiz, modules_completed) VALUES ($1, $2, $3)`, [
    user.id,
    quiz,
    quiz === 'standard' ? [] : [...TRAINING_MODULES],
  ]);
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
  if (answers.length !== QUIZZES[app.quiz].length) throw new HttpError(400, 'validation');

  const { score, wrong } = gradeQuiz(answers, app.quiz);
  const passPercent = passPercentFor(app.quiz);
  const passed = score >= passPercent;
  // A new applicant goes on to the identity check; a returning volunteer (identity
  // already verified) gets the badge back at once.
  const returning = app.quiz !== 'standard';
  const reinstated = await tx(async (client) => {
    await query(
      `UPDATE volunteer_applications
          SET quiz_attempts = quiz_attempts + 1,
              quiz_best_score = greatest(coalesce(quiz_best_score, 0), $2),
              last_attempt_at = now(),
              quiz_passed_at = CASE WHEN $3 THEN now() ELSE quiz_passed_at END,
              status = CASE WHEN $3 THEN $4::application_status ELSE status END,
              decided_at = CASE WHEN $3 AND $4 = 'approved' THEN now() ELSE decided_at END
        WHERE id = $1`,
      [app.id, score, passed, returning ? 'approved' : 'awaiting_review'],
      client,
    );
    if (!passed || !returning) return false;
    return reinstateAfterRetake(userId, client);
  });
  if (reinstated) {
    await addNotice(userId, 'volunteer_reinstated');
    await audit({ id: null, username: 'system' }, 'volunteer.reinstate', { type: 'user', id: userId }, { reason: 'retake_quiz', quiz: app.quiz, score });
    const state = await getVolunteerState(userId);
    if (state) emitToUser(userId, 'volunteer:state', state);
  }
  return { score, passed, wrong, passPercent, reinstated };
}

/**
 * Give the badge back after a passed retake quiz: on probation again, with a
 * fresh volunteer rating (the old ratings would otherwise remove it again at once).
 * Strikes stay. Returns false if the badge isn't removed (nothing to give back).
 */
async function reinstateAfterRetake(userId: string, client: Db): Promise<boolean> {
  const vol = await one<{ strikes: number }>(
    `SELECT strikes FROM volunteers WHERE user_id = $1 AND status = 'revoked' FOR UPDATE`,
    [userId],
    client,
  );
  if (!vol || vol.strikes >= config.volunteers.maxStrikes) return false;
  const probation = config.volunteers.probationChats;
  await query(
    `UPDATE volunteers
        SET status = $2, probation_remaining = $3, rating_sum = 0, rating_count = 0,
            approved_at = now(), updated_at = now()
      WHERE user_id = $1`,
    [userId, probation > 0 ? 'probation' : 'active', probation],
    client,
  );
  await query(`DELETE FROM volunteer_rating_votes WHERE volunteer_id = $1`, [userId], client);
  return true;
}

/* ─────────────────────────────────────────────────── after a chat ──────── */

/**
 * Bookkeeping when a volunteer chat ends: probation count, and a review copy
 * of the chat while the volunteer is on probation.
 */
export async function finalizeVolunteerChat(chat: ChatRow): Promise<void> {
  const volunteerId = chat.volunteer_id;
  if (!volunteerId) return;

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
    // There are no age groups: the identity check outside the chat confirms the volunteer is an adult.
    const user = await one(`SELECT 1 FROM users WHERE id = $1`, [app.user_id], client);
    if (!user) throw new HttpError(404, 'not_found');

    await query(
      `INSERT INTO restricted.volunteer_identities (subject_hmac, identity_enc, verified_by) VALUES ($1, $2, $3)
       ON CONFLICT (subject_hmac) DO UPDATE SET identity_enc = EXCLUDED.identity_enc, verified_by = EXCLUDED.verified_by, verified_at = now()`,
      [identityLink(app.user_id), encryptJson({ ...identity, verifiedAt: new Date().toISOString() }, config.keys.identity), admin.id],
      client,
    );
    const probation = config.volunteers.probationChats;
    await query(
      `INSERT INTO volunteers (user_id, status, probation_remaining, approved_by)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id) DO UPDATE SET status = EXCLUDED.status, probation_remaining = EXCLUDED.probation_remaining,
                                           approved_by = EXCLUDED.approved_by, approved_at = now(), updated_at = now()`,
      [app.user_id, probation > 0 ? 'probation' : 'active', probation, admin.id],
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

/**
 * Suspend / revoke / reinstate the badge. Takes effect immediately. Revoking a
 * badge that wasn't already revoked adds a strike (see ./strikes.ts); a
 * moderator's reinstate gives the badge back but leaves the strikes as they are.
 */
export async function setBadgeStatus(
  userId: string,
  status: 'suspended' | 'revoked' | 'active',
  notice?: NoticeKind,
): Promise<boolean> {
  const row = await tx(async (client) => {
    const before = await one<{ status: VolunteerState['status'] }>(
      `SELECT status FROM volunteers WHERE user_id = $1 FOR UPDATE`,
      [userId],
      client,
    );
    if (!before) return null;
    const strike = status === 'revoked' && before.status !== 'revoked';
    const after = await one<Pick<VolunteerRow, 'strikes' | 'last_strike_at'>>(
      `UPDATE volunteers
          SET status = $2, updated_at = now(),
              strikes = CASE WHEN $3 THEN strikes + 1 ELSE strikes END,
              last_strike_at = CASE WHEN $3 THEN now() ELSE last_strike_at END
        WHERE user_id = $1
        RETURNING strikes, last_strike_at`,
      [userId, status, strike],
      client,
    );
    return after && { ...after, strike };
  });
  if (!row) return false;
  if (status !== 'active') {
    // End any chat in which this person is currently acting as the volunteer.
    const chats = await query<{ id: string }>(`SELECT id FROM chats WHERE volunteer_id = $1 AND status = 'active'`, [userId]);
    for (const c of chats.rows) await endChat(c.id, 'moderation', null);
    await addNotice(userId, notice ?? (status === 'revoked' ? 'volunteer_revoked' : 'volunteer_suspended'));
  }
  if (row.strike) {
    // What the strike means for them: when they can try again, or that it was the last one.
    const standing = standingOf(row);
    if (standing.banned) await addNotice(userId, 'volunteer_banned');
    else await addNotice(userId, 'volunteer_strike', standing.reapplyAt);
  }
  const state = await getVolunteerState(userId);
  if (state) emitToUser(userId, 'volunteer:state', state);
  return true;
}

/**
 * Record a rating the volunteer received while acting as the volunteer (one vote
 * per person: a newer rating from the same person replaces the old one), then
 * apply the automatic rule: once they have at least minRatings ratings, an
 * average below minAverageRating removes the badge (they become a normal user).
 * Returns true when the badge was removed.
 */
export async function applyVolunteerRating(userId: string, raterId: string, score: number): Promise<boolean> {
  // One vote per person per volunteer: a newer rating replaces the older one.
  // The rater is stored only as a keyed hash of the pair, never as an id.
  const pair = hmac(config.keys.identityHmac, `volunteer-rating:${raterId}:${userId}`);
  const row = await tx(async (client) => {
    const exists = await one(`SELECT 1 FROM volunteers WHERE user_id = $1 FOR UPDATE`, [userId], client);
    if (!exists) return null;
    await query(
      `INSERT INTO volunteer_rating_votes (pair_hmac, volunteer_id, score) VALUES ($1, $2, $3)
       ON CONFLICT (pair_hmac) DO UPDATE SET score = EXCLUDED.score, updated_at = now()`,
      [pair, userId, score],
      client,
    );
    return one<{ rating_sum: number; rating_count: number; status: VolunteerState['status'] }>(
      `UPDATE volunteers v
          SET rating_sum = t.sum, rating_count = t.count, updated_at = now()
         FROM (SELECT coalesce(sum(score), 0)::int AS sum, count(*)::int AS count
                 FROM volunteer_rating_votes WHERE volunteer_id = $1) t
        WHERE v.user_id = $1
        RETURNING v.rating_sum, v.rating_count, v.status`,
      [userId],
      client,
    );
  });
  if (!row || row.status === 'revoked') return false;
  const { minRatings, minAverageRating } = config.volunteers;
  if (!failsRatingRule(row.rating_sum, row.rating_count, minRatings, minAverageRating)) return false;
  const average = row.rating_sum / row.rating_count;
  if (!(await setBadgeStatus(userId, 'revoked', 'volunteer_revoked_rating'))) return false;
  await audit({ id: null, username: 'system' }, 'volunteer.revoke', { type: 'user', id: userId }, {
    reason: 'low_rating',
    average: Math.round(average * 10) / 10,
    ratings: row.rating_count,
  });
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
