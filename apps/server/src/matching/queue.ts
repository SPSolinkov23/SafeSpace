/**
 * Waiting queues live in Redis (one per age pool + one for "volunteer only").
 * A matcher, guarded by a Redis lock so only one server instance runs it at a
 * time, pairs people using the pure rules in ./pairing.ts.
 */
import { AGE_BRACKETS, type AgeBracket, type MatchMode, type QueueJoinResult, type QueueStatus } from '@liberhack/shared';
import type { AuthUser } from '../auth/sessions';
import { config } from '../config';
import { one, query, tx } from '../db';
import { randomToken } from '../lib/crypto';
import { redis } from '../redis';
import { emitToUser, isUserOnline } from '../realtime/emit';
import { createChat, getActiveChatId } from '../chat/service';
import { ENTRY_TTL_SECONDS, keys } from './keys';
import {
  isWidened,
  pairPeers,
  pairWithVolunteers,
  type PairingContext,
  type VolunteerCandidate,
  type Waiting,
} from './pairing';

export async function joinQueue(user: AuthUser, mode: MatchMode): Promise<QueueJoinResult> {
  if (user.status !== 'active') return { ok: false, error: 'suspended' };
  const activeChat = await getActiveChatId(user.id);
  if (activeChat) return { ok: false, error: 'already_in_chat', chatId: activeChat };
  const profile = await one<{ setup_done: boolean; can_help: string[]; needs_help: string[]; style: Waiting['style'] }>(
    `SELECT setup_done, can_help, needs_help, style FROM profiles WHERE user_id = $1`,
    [user.id],
  );
  if (!profile?.setup_done) return { ok: false, error: 'profile_incomplete' };

  await leaveQueue(user.id);
  // Someone looking for support is not available to give it at the same time.
  await redis.srem(keys.availableVolunteers, user.id);

  const entry: Waiting = {
    userId: user.id,
    bracket: user.ageBracket,
    mode,
    canHelp: profile.can_help,
    needsHelp: profile.needs_help,
    style: profile.style,
    joinedAt: Date.now(),
  };
  const queueKey = mode === 'volunteer' ? keys.volunteerQueue : keys.pool(user.ageBracket);
  await redis
    .multi()
    .set(keys.entry(user.id), JSON.stringify(entry), 'EX', ENTRY_TTL_SECONDS)
    .zadd(queueKey, entry.joinedAt, user.id)
    .exec();

  scheduleMatch();
  return { ok: true, status: await statusFor(entry, Date.now()) };
}

export async function leaveQueue(userId: string): Promise<void> {
  const multi = redis.multi().zrem(keys.volunteerQueue, userId).del(keys.entry(userId));
  for (const bracket of AGE_BRACKETS) multi.zrem(keys.pool(bracket), userId);
  await multi.exec();
}

export async function isQueued(userId: string): Promise<boolean> {
  return (await redis.exists(keys.entry(userId))) === 1;
}

/* ───────────────────────────────────────────────────────────── matcher ─── */

let pending: NodeJS.Timeout | null = null;

/** Run the matcher soon (debounced). */
export function scheduleMatch(): void {
  if (pending) return;
  pending = setTimeout(() => {
    pending = null;
    runMatcher().catch((err) => console.error('[matcher]', err));
  }, 100);
}

export async function runMatcher(): Promise<void> {
  const token = randomToken(8);
  const locked = await redis.set(keys.matcherLock, token, 'PX', 10_000, 'NX');
  if (!locked) return;
  try {
    const now = Date.now();
    for (const bracket of AGE_BRACKETS) await matchPool(bracket, now);
    await matchVolunteers(now);
    await broadcastStatuses(now);
  } finally {
    if ((await redis.get(keys.matcherLock)) === token) await redis.del(keys.matcherLock);
  }
}

async function loadEntries(queueKey: string): Promise<Waiting[]> {
  const ids = await redis.zrange(queueKey, 0, -1);
  if (ids.length === 0) return [];
  const raws = await redis.mget(ids.map(keys.entry));
  const entries: Waiting[] = [];
  const stale: string[] = [];
  ids.forEach((id, i) => {
    const raw = raws[i];
    if (raw) entries.push(JSON.parse(raw) as Waiting);
    else stale.push(id);
  });
  if (stale.length) await redis.zrem(queueKey, ...stale);
  return onlineOnly(entries, async (gone) => {
    for (const w of gone) await leaveQueue(w.userId);
  });
}

/**
 * Only people with an open connection can be matched. After a crash or restart
 * the disconnect clean-up never ran, so queues may hold people who are gone.
 */
async function onlineOnly<T extends { userId: string }>(items: T[], onGone: (gone: T[]) => Promise<void>): Promise<T[]> {
  const online = await Promise.all(items.map((i) => isUserOnline(i.userId)));
  const gone = items.filter((_, i) => !online[i]);
  if (gone.length) await onGone(gone);
  return items.filter((_, i) => online[i]);
}

async function avoidPredicate(userIds: string[]): Promise<PairingContext['avoid']> {
  if (userIds.length < 2) return () => false;
  const blocks = await query<{ blocker_id: string; blocked_id: string }>(
    `SELECT blocker_id, blocked_id FROM blocks WHERE blocker_id = ANY($1::uuid[]) AND blocked_id = ANY($1::uuid[])`,
    [userIds],
  );
  const blocked = new Set(blocks.rows.map((r) => `${r.blocker_id}:${r.blocked_id}`));
  const last = await redis.mget(userIds.map(keys.lastPartner));
  const lastPartner = new Map(userIds.map((id, i) => [id, last[i]]));
  return (a, b) => blocked.has(`${a}:${b}`) || blocked.has(`${b}:${a}`) || lastPartner.get(a) === b || lastPartner.get(b) === a;
}

function context(now: number, avoid: PairingContext['avoid']): PairingContext {
  return {
    now,
    topicFallbackMs: config.matching.topicFallbackMs,
    probationWithMinors: config.volunteers.probationWithMinors,
    avoid,
  };
}

async function matchPool(bracket: AgeBracket, now: number): Promise<void> {
  const waiting = await loadEntries(keys.pool(bracket));
  if (waiting.length < 2) return;
  const ctx = context(now, await avoidPredicate(waiting.map((w) => w.userId)));
  for (const [a, b] of pairPeers(waiting, ctx)) {
    await createMatch(a, b, {
      mode: a.mode === 'topic' || b.mode === 'topic' ? 'topic' : 'random',
      volunteer: null,
    });
  }
}

async function eligibleVolunteers(): Promise<VolunteerCandidate[]> {
  const ids = await redis.smembers(keys.availableVolunteers);
  if (ids.length === 0) return [];
  const res = await query<{ user_id: string; status: 'probation' | 'active'; age_bracket: AgeBracket; can_help: string[]; style: Waiting['style'] }>(
    `SELECT v.user_id, v.status, u.age_bracket, p.can_help, p.style
       FROM volunteers v
       JOIN users u ON u.id = v.user_id
       JOIN profiles p ON p.user_id = v.user_id
       LEFT JOIN volunteer_usage vu ON vu.user_id = v.user_id AND vu.day = current_date
      WHERE v.user_id = ANY($1::uuid[])
        AND v.status IN ('probation', 'active')
        AND u.status = 'active'
        AND u.age_bracket = 'adult'
        AND coalesce(vu.seconds, 0) < v.daily_cap_minutes * 60
        AND NOT EXISTS (SELECT 1 FROM chat_participants cp JOIN chats c ON c.id = cp.chat_id
                         WHERE cp.user_id = v.user_id AND c.status = 'active')`,
    [ids],
  );
  const candidates = res.rows.map((r) => ({ userId: r.user_id, status: r.status, bracket: r.age_bracket, canHelp: r.can_help, style: r.style }));
  return onlineOnly(candidates, async (gone) => {
    await redis.srem(keys.availableVolunteers, ...gone.map((v) => v.userId));
  });
}

async function matchVolunteers(now: number): Promise<void> {
  const seekers = await loadEntries(keys.volunteerQueue);
  if (seekers.length === 0) return;
  const volunteers = await eligibleVolunteers();
  if (volunteers.length === 0) return;
  const ctx = context(now, await avoidPredicate([...seekers.map((s) => s.userId), ...volunteers.map((v) => v.userId)]));
  for (const { seeker, volunteer } of pairWithVolunteers(seekers, volunteers, ctx)) {
    await createMatch(seeker, { userId: volunteer.userId, bracket: volunteer.bracket }, { mode: 'volunteer', volunteer });
  }
}

async function createMatch(
  a: Pick<Waiting, 'userId' | 'bracket'>,
  b: Pick<Waiting, 'userId' | 'bracket'>,
  opts: { mode: MatchMode; volunteer: VolunteerCandidate | null },
): Promise<void> {
  // Last line of defence in code (the database trigger is the one after this).
  if (!opts.volunteer && a.bracket !== b.bracket) throw new Error('age pool violation in peer match');
  if (opts.volunteer && (opts.volunteer.bracket !== 'adult' || opts.volunteer.userId !== b.userId)) {
    throw new Error('volunteer match without a certified adult volunteer');
  }

  let chatId: string | null = null;
  try {
    chatId = await tx(async (client) => {
      const busy = await one(
        `SELECT 1 FROM chat_participants cp JOIN chats c ON c.id = cp.chat_id
          WHERE cp.user_id = ANY($1::uuid[]) AND c.status = 'active' LIMIT 1`,
        [[a.userId, b.userId]],
        client,
      );
      if (busy) return null;
      return createChat(client, {
        userIds: [a.userId, b.userId],
        mode: opts.mode,
        involvesMinor: a.bracket === 'under18' || b.bracket === 'under18',
        volunteerId: opts.volunteer?.userId ?? null,
        reviewRequired: opts.volunteer?.status === 'probation',
      });
    });
  } catch (err) {
    console.error('[matcher] could not create chat', (err as Error).message);
    return;
  }
  if (!chatId) return;

  await leaveQueue(a.userId);
  await leaveQueue(b.userId);
  await redis
    .multi()
    .set(keys.lastPartner(a.userId), b.userId, 'EX', 600)
    .set(keys.lastPartner(b.userId), a.userId, 'EX', 600)
    .exec();
  emitToUser(a.userId, 'match:found', { chatId });
  emitToUser(b.userId, 'match:found', { chatId });
}

/* ───────────────────────────────────────────────────────────── status ──── */

async function statusFor(entry: Waiting, now: number): Promise<QueueStatus> {
  const base: QueueStatus = {
    mode: entry.mode,
    waitingSince: new Date(entry.joinedAt).toISOString(),
    position: null,
    volunteersOnline: null,
    widened: isWidened(entry, { now, topicFallbackMs: config.matching.topicFallbackMs }),
  };
  if (entry.mode !== 'volunteer') return base;
  const [rank, online] = await Promise.all([redis.zrank(keys.volunteerQueue, entry.userId), redis.scard(keys.availableVolunteers)]);
  return { ...base, position: rank === null ? null : rank + 1, volunteersOnline: online };
}

async function broadcastStatuses(now: number): Promise<void> {
  for (const bracket of AGE_BRACKETS) {
    for (const w of await loadEntries(keys.pool(bracket))) {
      emitToUser(w.userId, 'queue:status', await statusFor(w, now));
    }
  }
  const seekers = await loadEntries(keys.volunteerQueue);
  if (seekers.length === 0) return;
  const online = (await eligibleVolunteers()).length;
  seekers
    .sort((x, y) => x.joinedAt - y.joinedAt)
    .forEach((s, i) => {
      emitToUser(s.userId, 'queue:status', {
        mode: 'volunteer',
        waitingSince: new Date(s.joinedAt).toISOString(),
        position: i + 1,
        volunteersOnline: online,
        widened: false,
      });
    });
}
