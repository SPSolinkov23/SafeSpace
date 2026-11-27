import {
  MAX_TAGS_PER_LIST,
  generateAvatar,
  generateHandle,
  isTopic,
  type AgeBracket,
  type MeResponse,
  type SupportStyle,
} from '@liberhack/shared';
import type pg from 'pg';
import { one, query, tx } from '../db';
import { accessKeyHash, randomInt, recoveryCode } from '../lib/crypto';
import { HttpError } from '../lib/http';
import { createUserSession, type AuthUser } from '../auth/sessions';
import { endAllChatsFor, getActiveChatId } from '../chat/service';
import { leaveQueue } from '../matching/queue';
import { deleteIdentity, getApplicationState, getVolunteerState, setAvailability } from '../volunteers/service';
import { disconnectUser } from '../realtime/emit';
import { unseenNotices } from './notices';
import { PROFILE_JOIN, PROFILE_SELECT, toPublicProfile, type ProfileRow } from './profile';

async function uniqueHandle(client: pg.PoolClient, userId: string | null): Promise<string> {
  for (let i = 0; i < 20; i++) {
    const handle = generateHandle(randomInt);
    const taken = await one(`SELECT 1 FROM profiles WHERE handle = $1 AND user_id IS DISTINCT FROM $2`, [handle, userId], client);
    if (!taken) return handle;
  }
  throw new Error('could not generate a unique handle');
}

/** "Start talking": a new anonymous identity. No username, no password. */
export async function startAnonymous(ageBracket: AgeBracket) {
  return tx(async (client) => {
    const user = await one<{ id: string }>(`INSERT INTO users (age_bracket) VALUES ($1) RETURNING id`, [ageBracket], client);
    const avatar = generateAvatar(randomInt);
    await query(
      `INSERT INTO profiles (user_id, handle, avatar_color, avatar_shape) VALUES ($1, $2, $3, $4)`,
      [user!.id, await uniqueHandle(client, null), avatar.color, avatar.shape],
      client,
    );
    const token = await createUserSession(user!.id, client);
    return { userId: user!.id, token };
  });
}

/** Restore an identity on this device with its access key. */
export async function restoreWithAccessKey(key: string) {
  const user = await one<{ id: string; status: string }>(`SELECT id, status FROM users WHERE access_key_hash = $1`, [accessKeyHash(key)]);
  if (!user) throw new HttpError(401, 'invalid_access_key');
  if (user.status === 'banned') throw new HttpError(403, 'account_banned');
  return { userId: user.id, token: await createUserSession(user.id) };
}

/** Create (or replace) the access key. Only its hash is stored; the key is shown once. */
export async function issueAccessKey(userId: string): Promise<string> {
  const key = recoveryCode();
  await query(`UPDATE users SET access_key_hash = $2 WHERE id = $1`, [userId, accessKeyHash(key)]);
  return key;
}

export async function getMe(user: AuthUser): Promise<MeResponse> {
  const [profileRow, account, volunteer, application, notices, activeChatId] = await Promise.all([
    one<ProfileRow>(`SELECT ${PROFILE_SELECT} FROM ${PROFILE_JOIN} WHERE p.user_id = $1`, [user.id]),
    one<{ created_at: Date; has_key: boolean }>(`SELECT created_at, access_key_hash IS NOT NULL AS has_key FROM users WHERE id = $1`, [user.id]),
    getVolunteerState(user.id),
    getApplicationState(user.id),
    unseenNotices(user.id),
    getActiveChatId(user.id),
  ]);
  if (!profileRow || !account) throw new HttpError(401, 'unauthorized');
  return {
    account: {
      ageBracket: user.ageBracket,
      status: user.status,
      suspendedUntil: user.suspendedUntil?.toISOString() ?? null,
      createdAt: account.created_at.toISOString(),
      hasAccessKey: account.has_key,
    },
    profile: { ...toPublicProfile(profileRow), setupDone: profileRow.setup_done },
    volunteer,
    application,
    notices,
    activeChatId,
  };
}

export async function updateProfile(userId: string, input: { canHelp: string[]; needsHelp: string[]; style: SupportStyle }) {
  const clean = (list: string[]) => [...new Set(list.filter(isTopic))].slice(0, MAX_TAGS_PER_LIST);
  await query(
    `UPDATE profiles SET can_help = $2, needs_help = $3, style = $4, setup_done = true, updated_at = now() WHERE user_id = $1`,
    [userId, clean(input.canHelp), clean(input.needsHelp), input.style],
  );
}

/** New handle + avatar. Moderation history stays attached to the account. */
export async function rerollIdentity(userId: string) {
  await tx(async (client) => {
    const avatar = generateAvatar(randomInt);
    await query(
      `UPDATE profiles SET handle = $2, avatar_color = $3, avatar_shape = $4, updated_at = now() WHERE user_id = $1`,
      [userId, await uniqueHandle(client, userId), avatar.color, avatar.shape],
      client,
    );
  });
}

/** "Forget me": permanently deletes the identity and everything attached to it. */
export async function deleteAccount(userId: string): Promise<void> {
  await leaveQueue(userId);
  await setAvailability(userId, false).catch(() => {});
  await endAllChatsFor(userId, 'account_deleted');
  await deleteIdentity(userId);
  await query(`DELETE FROM users WHERE id = $1`, [userId]);
  await disconnectUser(userId);
}
