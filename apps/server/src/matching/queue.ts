/**
 * Waiting queues live in Redis, one per mode (talk / listen / mutual).
 * A matcher, guarded by a Redis lock so only one server instance runs it at a
 * time, pairs people using the pure rules in ./pairing.ts:
 *
 *   talk ↔ listen        (one shares, the other listens)
 *   mutual ↔ mutual      (both share and listen)
 *
 * Every match is exactly two people. A certified Trained Volunteer who joins
 * as a listener is recorded as the chat's volunteer (badge, probation review,
 * daily cap).
 */
import {
  MATCH_MODES,
  PARTNER_MODE,
  ROLE_FOR_MODE,
  type MatchMode,
  type QueueJoinResult,
  type QueueStatus,
} from '@safespace/shared';
import type { AuthUser } from '../auth/sessions';
import { config } from '../config';
import { one, query, tx, type Db } from '../db';
import { randomToken } from '../lib/crypto';
import { redis } from '../redis';
import { emitToUser, isUserOnline } from '../realtime/emit';
import { createChat, getActiveChatId } from '../chat/service';
import { getVolunteerState } from '../volunteers/service';
import { ENTRY_TTL_SECONDS, keys } from './keys';
import { pairWaiting, volunteerPairAllowed, type PairingContext, type Waiting } from './pairing';

export async function joinQueue(user: AuthUser, mode: MatchMode): Promise<QueueJoinResult> {
  if (user.status !== 'active') return { ok: false, error: 'suspended' };
  const activeChat = await getActiveChatId(user.id);
  if (activeChat) return { ok: false, error: 'already_in_chat', chatId: activeChat };

  // A volunteer who has used up today's limit can still talk, but not listen.
  if (mode === 'listen') {
    const volunteer = await getVolunteerState(user.id);
    if (volunteer && (volunteer.status === 'active' || volunteer.status === 'probation') && volunteer.usedMinutesToday >= volunteer.dailyCapMinutes) {
      return { ok: false, error: 'volunteer_cap_reached' };
    }
  }

  const profile = await one<{ can_help: string[]; needs_help: string[]; style: Waiting['style'] }>(
    `SELECT can_help, needs_help, style FROM profiles WHERE user_id = $1`,
    [user.id],
  );

  await leaveQueue(user.id);
  const entry: Waiting = {
    userId: user.id,
    mode,
    canHelp: profile?.can_help ?? [],
    needsHelp: profile?.needs_help ?? [],
    style: profile?.style ?? 'listen',
    joinedAt: Date.now(),
  };
  await redis
    .multi()
    .set(keys.entry(user.id), JSON.stringify(entry), 'EX', ENTRY_TTL_SECONDS)
    .zadd(keys.queue(mode), entry.joinedAt, user.id)
    .exec();

  scheduleMatch();
  return { ok: true, status: await statusFor(entry) };
}

export async function leaveQueue(userId: string): Promise<void> {
  const multi = redis.multi().del(keys.entry(userId));
  for (const mode of MATCH_MODES) multi.zrem(keys.queue(mode), userId);
  await multi.exec();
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
    const waiting = (await Promise.all(MATCH_MODES.map((m) => loadEntries(m)))).flat();
    if (waiting.length >= 2) {
      const userIds = waiting.map((w) => w.userId);
      const volunteers = await badgeHolders(userIds);
      const ctx: PairingContext = {
        avoid: await avoidPredicate(userIds),
        isVolunteer: (id) => volunteers.has(id),
        volunteerPairAfterMs: config.matching.volunteerPairAfterSeconds * 1000,
        now: Date.now(),
      };
      for (const [a, b] of pairWaiting(waiting, ctx)) await createMatch(a, b);
    }
    await broadcastStatuses();
  } finally {
    if ((await redis.get(keys.matcherLock)) === token) await redis.del(keys.matcherLock);
  }
}

async function loadEntries(mode: MatchMode): Promise<Waiting[]> {
  const queueKey = keys.queue(mode);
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
  const isBlocked = (a: string, b: string) => blocked.has(`${a}:${b}`) || blocked.has(`${b}:${a}`);
  // Optional re-match cooldown (REMATCH_COOLDOWN_SECONDS); off by default.
  if (config.matching.rematchCooldownSeconds <= 0) return isBlocked;
  const last = await redis.mget(userIds.map(keys.lastPartner));
  const lastPartner = new Map(userIds.map((id, i) => [id, last[i]]));
  return (a, b) => isBlocked(a, b) || lastPartner.get(a) === b || lastPartner.get(b) === a;
}

/** Who among these holds a valid volunteer badge (probation or active). */
async function badgeHolders(userIds: string[], client?: Db): Promise<Set<string>> {
  const rows = await query<{ user_id: string }>(
    `SELECT user_id FROM volunteers WHERE user_id = ANY($1::uuid[]) AND status IN ('probation', 'active')`,
    [userIds],
    client,
  );
  return new Set(rows.rows.map((r) => r.user_id));
}

async function createMatch(a: Waiting, b: Waiting): Promise<void> {
  // Last line of defence in code (the database trigger is the one after this).
  if (PARTNER_MODE[a.mode] !== b.mode) throw new Error(`incompatible modes ${a.mode}/${b.mode}`);
  const kind = a.mode === 'mutual' ? 'mutual' : 'support';
  const listener = a.mode === 'listen' ? a : b.mode === 'listen' ? b : null;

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
      // Two volunteers only once one has waited long enough (also checked before pairing).
      const badges = await badgeHolders([a.userId, b.userId], client);
      const afterMs = config.matching.volunteerPairAfterSeconds * 1000;
      if (!volunteerPairAllowed(a, b, badges.size >= 2, Date.now(), afterMs)) return null;
      // A listener with a valid badge is the chat's Trained Volunteer.
      const volunteer = listener
        ? await one<{ status: 'probation' | 'active' }>(
            `SELECT status FROM volunteers WHERE user_id = $1 AND status IN ('probation', 'active')`,
            [listener.userId],
            client,
          )
        : null;
      return createChat(client, {
        kind,
        participants: [
          { userId: a.userId, role: ROLE_FOR_MODE[a.mode] },
          { userId: b.userId, role: ROLE_FOR_MODE[b.mode] },
        ],
        volunteerId: volunteer && listener ? listener.userId : null,
        reviewRequired: volunteer?.status === 'probation',
      });
    });
  } catch (err) {
    console.error('[matcher] could not create chat', (err as Error).message);
    return;
  }
  if (!chatId) return;

  await leaveQueue(a.userId);
  await leaveQueue(b.userId);
  const cooldown = config.matching.rematchCooldownSeconds;
  if (cooldown > 0) {
    await redis
      .multi()
      .set(keys.lastPartner(a.userId), b.userId, 'EX', cooldown)
      .set(keys.lastPartner(b.userId), a.userId, 'EX', cooldown)
      .exec();
  }
  emitToUser(a.userId, 'match:found', { chatId });
  emitToUser(b.userId, 'match:found', { chatId });
}

/* ───────────────────────────────────────────────────────────── status ──── */

async function partnersWaiting(mode: MatchMode, userId: string): Promise<number> {
  const partnerQueue = keys.queue(PARTNER_MODE[mode]);
  const count = await redis.zcard(partnerQueue);
  // In the mutual queue you are counted yourself.
  if (mode === 'mutual' && (await redis.zscore(partnerQueue, userId)) !== null) return Math.max(0, count - 1);
  return count;
}

async function statusFor(entry: Waiting): Promise<QueueStatus> {
  return {
    mode: entry.mode,
    waitingSince: new Date(entry.joinedAt).toISOString(),
    partnersWaiting: await partnersWaiting(entry.mode, entry.userId),
  };
}

async function broadcastStatuses(): Promise<void> {
  for (const mode of MATCH_MODES) {
    for (const w of await loadEntries(mode)) emitToUser(w.userId, 'queue:status', await statusFor(w));
  }
}
