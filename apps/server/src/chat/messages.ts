/**
 * The message pipeline. EVERY message passes through here before delivery:
 *
 *   rate limit → length → membership → filters (PII, grooming, sexual, crisis)
 *   → block / ask-to-confirm / deliver → flag + snapshot when needed
 *   → reset the inactivity timer → push to both people
 */
import { checkMessage, defaultRules, type RiskCategory } from '@safespace/filters';
import type { SendResult } from '@safespace/shared';
import { config } from '../config';
import { one, query } from '../db';
import { encrypt } from '../lib/crypto';
import { hitLimit } from '../lib/rate-limit';
import { redis } from '../redis';
import { emitToUser } from '../realtime/emit';
import { flagChat } from '../moderation/service';
import { banUserWithIp } from '../moderation/actions';
import { loadChatFor, storeMessage } from './service';

const MESSAGE_LIMIT = { count: 15, windowSeconds: 10 };

async function isSuspended(userId: string): Promise<boolean> {
  const row = await one<{ status: string; suspended_until: Date | null }>(`SELECT status, suspended_until FROM users WHERE id = $1`, [userId]);
  if (!row) return true;
  if (row.status === 'banned') return true;
  return row.status === 'suspended' && (!row.suspended_until || row.suspended_until > new Date());
}

/** Repeated attempts to get around the filters: stronger warning, then account review. */
async function registerStrike(userId: string, chatId: string, text: string): Promise<'normal' | 'strong' | 'flagged'> {
  const s = defaultRules.thresholds.strikes;
  const window = s.windowHours * 3600;
  const key = `strikes:${userId}`;
  const res = await redis.multi().incr(key).expire(key, window, 'NX').exec();
  const count = Number(res?.[0]?.[1] ?? 1);
  if (count >= s.flagAccountAt) {
    const first = await redis.set(`strikes:flagged:${userId}`, '1', 'EX', window, 'NX');
    if (first) {
      await flagChat({ chatId, source: 'auto', reasons: ['auto.piiRepeated'], subjectUserId: userId, evidence: text });
    }
    return 'flagged';
  }
  return count >= s.strongWarningAt ? 'strong' : 'normal';
}

/**
 * Banned words (slurs, abuse aimed at the other person): every blocked message
 * counts. At ABUSE_REVIEW_AT the account goes to a moderator; at ABUSE_BAN_AT
 * (within ABUSE_WINDOW_DAYS) it is banned together with its IP.
 */
async function registerAbuse(userId: string, chatId: string, text: string): Promise<'normal' | 'strong' | 'flagged'> {
  const m = config.moderation;
  const key = `abuse:${userId}`;
  const res = await redis.multi().incr(key).expire(key, m.abuseWindowDays * 86_400, 'NX').exec();
  const count = Number(res?.[0]?.[1] ?? 1);
  if (count >= m.abuseBanAt) {
    await redis.del(key);
    await flagChat({ chatId, source: 'auto', reasons: ['auto.abuseBan'], subjectUserId: userId, evidence: text });
    // A moment later, so this reply (with its "banned" warning) still reaches the sender before
    // the ban signs them out and closes their connection.
    setTimeout(() => {
      banUserWithIp(userId, 'abuse').catch((err) => console.error('[abuse] ban failed', err));
    }, 300);
    return 'flagged';
  }
  if (count === m.abuseReviewAt) {
    await flagChat({ chatId, source: 'auto', reasons: ['auto.abuseRepeated'], subjectUserId: userId, evidence: text });
  }
  // The last warnings before the ban.
  return count >= Math.ceil(m.abuseBanAt / 2) ? 'strong' : 'normal';
}

function flagReasonCodes(reasons: RiskCategory[]): string[] {
  return reasons.map((r) => `auto.${r}`);
}

export async function sendMessage(userId: string, chatId: string, rawText: string, confirm: boolean): Promise<SendResult> {
  const text = String(rawText ?? '').replace(/\r\n?/g, '\n').trim();
  if (!text) return { ok: false, error: 'empty' };
  if ([...text].length > config.chat.maxLength) return { ok: false, error: 'too_long' };

  const limit = await hitLimit('msg', userId, MESSAGE_LIMIT.count, MESSAGE_LIMIT.windowSeconds);
  if (!limit.allowed) return { ok: false, error: 'rate_limited' };
  if (await isSuspended(userId)) return { ok: false, error: 'suspended' };

  const loaded = await loadChatFor(chatId, userId);
  if (!loaded) return { ok: false, error: 'not_found' };
  if (loaded.chat.status !== 'active' || loaded.me.left_at) return { ok: false, error: 'chat_ended' };
  const partnerId = loaded.partner?.user_id ?? null;
  // Ages are unknown (anyone can join), so every chat gets the stricter rules by default.
  const strict = config.chat.strictFilters;

  const verdict = checkMessage(text, { strict });

  // The writer sees the helpline banner even if the message itself is blocked.
  if (verdict.crisis) emitToUser(userId, 'chat:safety', { chatId, kind: 'crisis', audience: 'self' });

  if (verdict.action === 'block') {
    if (verdict.flagReasons.length) {
      // Keep the blocked text as evidence: it never reached the other person.
      await flagChat({ chatId, source: 'auto', reasons: flagReasonCodes(verdict.flagReasons), subjectUserId: userId, evidence: text });
    }
    const strikeLevel = verdict.abusive
      ? await registerAbuse(userId, chatId, text)
      : verdict.strike
        ? await registerStrike(userId, chatId, text)
        : 'normal';
    return { ok: false, error: verdict.blockCode!, strikeLevel };
  }

  if (verdict.action === 'confirm' && !confirm) {
    return { ok: false, error: 'needs_confirm', warnings: verdict.softWarnings };
  }

  // ── deliver
  const stored = await storeMessage(chatId, userId, encrypt(text));
  const at = stored.at.toISOString();
  emitToUser(userId, 'chat:message', { chatId, message: { id: stored.id, mine: true, text, at } });
  if (partnerId) emitToUser(partnerId, 'chat:message', { chatId, message: { id: stored.id, mine: false, text, at } });
  if (stored.warningCleared) {
    const payload = { chatId, expiresAt: stored.expiresAt.toISOString() };
    emitToUser(userId, 'chat:expiry_reset', payload);
    if (partnerId) emitToUser(partnerId, 'chat:expiry_reset', payload);
  }

  // Flag AFTER storing, so the snapshot includes this message.
  if (verdict.flagReasons.length) {
    await flagChat({ chatId, source: 'auto', reasons: flagReasonCodes(verdict.flagReasons), subjectUserId: userId });
  }

  if (verdict.personalQuestion && partnerId) {
    emitToUser(partnerId, 'chat:safety', { chatId, kind: 'personal_question', audience: 'partner' });
    const counterKey = `pq:${chatId}:${userId}`;
    const res = await redis.multi().incr(counterKey).expire(counterKey, 86_400, 'NX').exec();
    const count = Number(res?.[0]?.[1] ?? 1);
    const threshold = defaultRules.thresholds.personalQuestionsBeforeFlag[strict ? 'strict' : 'normal'];
    if (count === threshold) {
      await flagChat({ chatId, source: 'auto', reasons: ['auto.personalQuestions'], subjectUserId: userId });
    }
  }

  if (verdict.crisis) {
    await query(`UPDATE chats SET crisis_by = $2 WHERE id = $1`, [chatId, userId]);
    if (partnerId) emitToUser(partnerId, 'chat:safety', { chatId, kind: 'crisis', audience: 'partner' });
  }

  return { ok: true, message: { id: stored.id, mine: true, text, at } };
}
