/** Admin actions against an account. Each one is audit-logged by the route. */
import type { AgeBracket } from '@liberhack/shared';
import { one, query, tx } from '../db';
import { HttpError } from '../lib/http';
import { destroyAllUserSessions } from '../auth/sessions';
import { endAllChatsFor } from '../chat/service';
import { leaveQueue } from '../matching/queue';
import { addNotice } from '../users/notices';
import { disconnectUser } from '../realtime/emit';
import { setAvailability, setBadgeStatus } from '../volunteers/service';

async function takeOffline(userId: string): Promise<void> {
  await leaveQueue(userId);
  await setAvailability(userId, false).catch(() => {});
  await endAllChatsFor(userId, 'moderation');
}

export async function warnUser(userId: string): Promise<void> {
  await addNotice(userId, 'warning');
}

export async function suspendUser(userId: string, days: number): Promise<Date> {
  const row = await one<{ suspended_until: Date }>(
    `UPDATE users SET status = 'suspended', suspended_until = now() + make_interval(days => $2)
      WHERE id = $1 AND status <> 'banned' RETURNING suspended_until`,
    [userId, days],
  );
  if (!row) throw new HttpError(404, 'not_found');
  await takeOffline(userId);
  await addNotice(userId, 'suspension', row.suspended_until);
  return row.suspended_until;
}

export async function unsuspendUser(userId: string): Promise<void> {
  await query(`UPDATE users SET status = 'active', suspended_until = NULL WHERE id = $1 AND status = 'suspended'`, [userId]);
}

export async function banUser(userId: string): Promise<void> {
  const row = await one(`UPDATE users SET status = 'banned', suspended_until = NULL WHERE id = $1 RETURNING id`, [userId]);
  if (!row) throw new HttpError(404, 'not_found');
  await takeOffline(userId);
  await setBadgeStatus(userId, 'revoked');
  await destroyAllUserSessions(userId);
  await disconnectUser(userId);
}

export async function unbanUser(userId: string): Promise<void> {
  await query(`UPDATE users SET status = 'active' WHERE id = $1 AND status = 'banned'`, [userId]);
}

/**
 * Only path that may change an age bracket. The database trigger refuses the
 * update unless `app.admin_bracket_change` is set for this transaction.
 */
export async function changeAgeBracket(userId: string, bracket: AgeBracket): Promise<void> {
  const changed = await tx(async (client) => {
    await client.query(`SELECT set_config('app.admin_bracket_change', 'on', true)`);
    const row = await one(
      `UPDATE users SET age_bracket = $2 WHERE id = $1 AND age_bracket <> $2 RETURNING id`,
      [userId, bracket],
      client,
    );
    return Boolean(row);
  });
  if (!changed) return;
  // Leave the old pool immediately.
  await takeOffline(userId);
  if (bracket === 'under18') await setBadgeStatus(userId, 'revoked');
  await addNotice(userId, 'bracket_changed');
}

export async function userSummary(userId: string) {
  const user = await one(
    `SELECT u.id, u.age_bracket, u.status, u.suspended_until, u.created_at,
            p.handle, p.avatar_color, p.avatar_shape, p.helped_count, p.rating_sum, p.rating_count,
            v.status AS volunteer_status, v.probation_remaining
       FROM users u JOIN profiles p ON p.user_id = u.id LEFT JOIN volunteers v ON v.user_id = u.id
      WHERE u.id = $1`,
    [userId],
  );
  if (!user) return null;
  const reports = await one<{ total: number; recent: number }>(
    `SELECT count(*)::int AS total,
            count(*) FILTER (WHERE created_at > now() - interval '30 days')::int AS recent
       FROM case_events WHERE source = 'report' AND reported_id = $1`,
    [userId],
  );
  const cases = await query(
    `SELECT id, kind, status, priority, reasons, resolution, created_at, closed_at
       FROM moderation_cases WHERE subject_user_id = $1 ORDER BY created_at DESC LIMIT 20`,
    [userId],
  );
  return {
    id: user.id,
    handle: user.handle,
    avatar: { color: user.avatar_color, shape: user.avatar_shape },
    ageBracket: user.age_bracket,
    status: user.status,
    suspendedUntil: user.suspended_until,
    createdAt: user.created_at,
    volunteerStatus: user.volunteer_status,
    probationRemaining: user.probation_remaining,
    helpedCount: user.helped_count,
    ratingAverage: user.rating_count ? Math.round((user.rating_sum / user.rating_count) * 10) / 10 : null,
    reportsTotal: reports?.total ?? 0,
    reportsLast30Days: reports?.recent ?? 0,
    cases: cases.rows,
  };
}
