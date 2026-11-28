import type { ChatEndReason, ChatKind, ChatMessage, ChatRole, ChatState } from '@safespace/shared';
import type pg from 'pg';
import { config } from '../config';
import { one, query, tx, type Db } from '../db';
import { decrypt } from '../lib/crypto';
import { HttpError } from '../lib/http';
import { emitToUser } from '../realtime/emit';
import { getPublicProfile } from '../users/profile';
import { preserveEvidenceBeforeDelete } from '../moderation/service';
import { finalizeVolunteerChat } from '../volunteers/service';

export interface ChatRow {
  id: string;
  kind: ChatKind;
  volunteer_id: string | null;
  review_required: boolean;
  status: 'active' | 'ended';
  end_reason: ChatEndReason | null;
  ended_by: string | null;
  crisis_by: string | null;
  created_at: Date;
  last_activity_at: Date;
  expires_at: Date;
  expiry_warned_at: Date | null;
  ended_at: Date | null;
}

export interface ParticipantRow {
  user_id: string;
  role: ChatRole;
  left_at: Date | null;
  rated_at: Date | null;
  reported_at: Date | null;
}

export interface StoredMessage {
  id: string;
  senderId: string | null;
  text: string;
  at: Date;
}

const inactivitySeconds = () => Math.round(config.chat.inactivityMs / 1000);

export async function createChat(
  client: pg.PoolClient,
  input: {
    kind: ChatKind;
    /** Exactly two people: strictly one-on-one. */
    participants: [{ userId: string; role: ChatRole }, { userId: string; role: ChatRole }];
    volunteerId: string | null;
    reviewRequired: boolean;
  },
): Promise<string> {
  const chat = await one<{ id: string }>(
    `INSERT INTO chats (kind, volunteer_id, review_required, expires_at)
     VALUES ($1, $2, $3, now() + make_interval(secs => $4)) RETURNING id`,
    [input.kind, input.volunteerId, input.reviewRequired, inactivitySeconds()],
    client,
  );
  const [a, b] = input.participants;
  await query(
    `INSERT INTO chat_participants (chat_id, user_id, role) VALUES ($1, $2, $3), ($1, $4, $5)`,
    [chat!.id, a.userId, a.role, b.userId, b.role],
    client,
  );
  return chat!.id;
}

export async function getChat(chatId: string, db?: Db): Promise<ChatRow | null> {
  return one<ChatRow>(`SELECT * FROM chats WHERE id = $1`, [chatId], db);
}

export async function getParticipants(chatId: string, db?: Db): Promise<ParticipantRow[]> {
  const res = await query<ParticipantRow>(
    `SELECT user_id, role, left_at, rated_at, reported_at FROM chat_participants WHERE chat_id = $1`,
    [chatId],
    db,
  );
  return res.rows;
}

/** "Check expiry on read": an expired chat is deleted the moment anyone looks at it. */
export async function loadLiveChat(chatId: string): Promise<ChatRow | null> {
  const chat = await getChat(chatId);
  if (!chat) return null;
  if (chat.expires_at.getTime() <= Date.now()) {
    await deleteChat(chatId);
    return null;
  }
  return chat;
}

/** Chat + both participants, only if `userId` is one of them. */
export async function loadChatFor(chatId: string, userId: string) {
  const chat = await loadLiveChat(chatId);
  if (!chat) return null;
  const parts = await getParticipants(chatId);
  const me = parts.find((p) => p.user_id === userId);
  if (!me) return null;
  const partner = parts.find((p) => p.user_id !== userId) ?? null;
  return { chat, me, partner };
}

export async function getActiveChatId(userId: string, db?: Db): Promise<string | null> {
  const row = await one<{ id: string }>(
    `SELECT c.id FROM chats c JOIN chat_participants p ON p.chat_id = c.id
      WHERE p.user_id = $1 AND c.status = 'active' AND c.expires_at > now()
      ORDER BY c.created_at DESC LIMIT 1`,
    [userId],
    db,
  );
  return row?.id ?? null;
}

export async function loadMessages(chatId: string, db?: Db): Promise<StoredMessage[]> {
  const res = await query<{ id: string; sender_id: string | null; body_enc: string; created_at: Date }>(
    `SELECT id, sender_id, body_enc, created_at FROM messages WHERE chat_id = $1 ORDER BY id`,
    [chatId],
    db,
  );
  return res.rows.map((r) => ({ id: String(r.id), senderId: r.sender_id, text: safeDecrypt(r.body_enc), at: r.created_at }));
}

function safeDecrypt(value: string): string {
  try {
    return decrypt(value);
  } catch {
    return '';
  }
}

export function toChatMessage(m: StoredMessage, viewerId: string): ChatMessage {
  return { id: m.id, mine: m.senderId === viewerId, text: m.text, at: m.at.toISOString() };
}

export async function getChatState(chatId: string, userId: string): Promise<ChatState | null> {
  const loaded = await loadChatFor(chatId, userId);
  if (!loaded) return null;
  const { chat, me, partner } = loaded;
  const [messages, partnerProfile] = await Promise.all([
    loadMessages(chatId),
    partner ? getPublicProfile(partner.user_id) : Promise.resolve(null),
  ]);
  const warningAt = chat.expires_at.getTime() - config.chat.warningMs;
  return {
    id: chat.id,
    kind: chat.kind,
    myRole: me.role,
    partnerRole: partner?.role ?? (me.role === 'talker' ? 'listener' : me.role === 'listener' ? 'talker' : 'mutual'),
    status: chat.status,
    endReason: chat.end_reason,
    iLeft: me.left_at !== null,
    partnerLeft: partner ? partner.left_at !== null : true,
    partner: partnerProfile,
    messages: messages.map((m) => toChatMessage(m, userId)),
    createdAt: chat.created_at.toISOString(),
    expiresAt: chat.expires_at.toISOString(),
    expiryWarning: chat.status === 'active' && Date.now() >= warningAt,
    crisisRole: chat.crisis_by ? (chat.crisis_by === userId ? 'self' : 'partner') : null,
    iAmVolunteer: chat.volunteer_id === userId,
    partnerIsVolunteer: Boolean(partner && chat.volunteer_id === partner.user_id),
    // Moderators can read any open chat (audited), so every chat shows the rule.
    mayBeReviewed: true,
    canRate: chat.status === 'ended' && !me.rated_at && partner !== null && messages.length > 0,
    alreadyReported: me.reported_at !== null,
  };
}

/** Store a message and restart the inactivity timer. Returns whether an expiry warning was cleared. */
export async function storeMessage(chatId: string, senderId: string, bodyEnc: string) {
  return tx(async (client) => {
    const msg = await one<{ id: string; created_at: Date }>(
      `INSERT INTO messages (chat_id, sender_id, body_enc) VALUES ($1, $2, $3) RETURNING id, created_at`,
      [chatId, senderId, bodyEnc],
      client,
    );
    const timer = await one<{ expires_at: Date; was_warned: Date | null }>(
      `WITH old AS (SELECT expiry_warned_at FROM chats WHERE id = $1)
       UPDATE chats SET last_activity_at = now(), expires_at = now() + make_interval(secs => $2), expiry_warned_at = NULL
        WHERE id = $1
       RETURNING expires_at, (SELECT expiry_warned_at FROM old) AS was_warned`,
      [chatId, inactivitySeconds()],
      client,
    );
    return { id: String(msg!.id), at: msg!.created_at, expiresAt: timer!.expires_at, warningCleared: timer!.was_warned !== null };
  });
}

/** Ends an active chat for both people. Returns false if it had already ended. */
export async function endChat(chatId: string, reason: ChatEndReason, byUserId: string | null): Promise<boolean> {
  const chat = await tx(async (client) => {
    const row = await one<ChatRow>(
      `UPDATE chats SET status = 'ended', end_reason = $2, ended_by = $3, ended_at = now()
        WHERE id = $1 AND status = 'active' RETURNING *`,
      [chatId, reason, byUserId],
      client,
    );
    if (row && byUserId) {
      await query(`UPDATE chat_participants SET left_at = now() WHERE chat_id = $1 AND user_id = $2`, [chatId, byUserId], client);
    }
    return row;
  });
  if (!chat) return false;

  const parts = await getParticipants(chatId);
  for (const p of parts) emitToUser(p.user_id, 'chat:ended', { chatId, reason, byMe: p.user_id === byUserId });

  await finalizeVolunteerChat(chat).catch((err) => console.error('[chat] volunteer finalize failed', err));
  return true;
}

/**
 * Permanently deletes a chat (messages and participants cascade). Any open
 * moderation case gets a fresh copy of the conversation FIRST.
 */
export async function deleteChat(chatId: string): Promise<void> {
  const chat = await getChat(chatId);
  if (!chat) return;
  if (chat.status === 'active') await endChat(chatId, 'expired', null);
  await preserveEvidenceBeforeDelete(chatId);
  const parts = await getParticipants(chatId);
  await query(`DELETE FROM chats WHERE id = $1`, [chatId]);
  for (const p of parts) emitToUser(p.user_id, 'chat:deleted', { chatId });
}

export async function leaveChat(chatId: string, userId: string): Promise<void> {
  const loaded = await loadChatFor(chatId, userId);
  if (!loaded) throw new HttpError(404, 'not_found');
  if (loaded.chat.status === 'active') await endChat(chatId, 'left', userId);
}

export async function blockPartner(chatId: string, userId: string): Promise<void> {
  const loaded = await loadChatFor(chatId, userId);
  if (!loaded) throw new HttpError(404, 'not_found');
  if (loaded.partner) {
    await query(`INSERT INTO blocks (blocker_id, blocked_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [userId, loaded.partner.user_id]);
  }
  if (loaded.chat.status === 'active') await endChat(chatId, 'blocked', userId);
}

/**
 * Rate the other person after a chat. Returns their user id when they hold the
 * volunteer badge (or acted as this chat's volunteer) and the rating was recorded, so the caller
 * can apply the volunteer-rating rule; otherwise null.
 */
export async function rateChat(chatId: string, userId: string, score: number, helped: boolean): Promise<string | null> {
  const loaded = await loadChatFor(chatId, userId);
  if (!loaded || !loaded.partner) throw new HttpError(404, 'not_found');
  if (loaded.chat.status !== 'ended') throw new HttpError(400, 'validation');
  const partnerId = loaded.partner.user_id;
  return tx(async (client) => {
    const marked = await one(
      `UPDATE chat_participants SET rated_at = now() WHERE chat_id = $1 AND user_id = $2 AND rated_at IS NULL RETURNING 1`,
      [chatId, userId],
      client,
    );
    if (!marked) return null;
    // Only aggregates are kept: no row links the rater to the person rated.
    await query(
      `UPDATE profiles SET rating_sum = rating_sum + $2, rating_count = rating_count + 1,
              helped_count = helped_count + $3, updated_at = now()
        WHERE user_id = $1`,
      [partnerId, score, helped ? 1 : 0],
      client,
    );
    // Every rating of someone who holds the volunteer badge counts towards their
    // volunteer rating, whatever the kind of chat (support or free conversation).
    const badge = await one(
      `SELECT 1 FROM volunteers WHERE user_id = $1 AND status IN ('probation', 'active')`,
      [partnerId],
      client,
    );
    return badge || loaded.chat.volunteer_id === partnerId ? partnerId : null;
  });
}

/** End every active chat a user is in (ban, suspension, deletion …). */
export async function endAllChatsFor(userId: string, reason: ChatEndReason): Promise<void> {
  const res = await query<{ id: string }>(
    `SELECT c.id FROM chats c JOIN chat_participants p ON p.chat_id = c.id WHERE p.user_id = $1 AND c.status = 'active'`,
    [userId],
  );
  for (const row of res.rows) await endChat(row.id, reason, null);
}
