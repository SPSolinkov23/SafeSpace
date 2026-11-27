/**
 * Background maintenance with BullMQ. One repeatable "sweep" job runs every
 * SWEEP_INTERVAL_SECONDS (on exactly one instance at a time) and:
 *
 *   1. sends "this chat will disappear soon" 30 min before expiry
 *   2. permanently deletes chats with no messages for 5 h
 *      (any open moderation case gets a fresh evidence copy first)
 *   3. deletes moderation copies past their maximum retention
 *   4. cleans expired sessions, ends finished suspensions, old usage rows
 *
 * Expiry is ALSO checked whenever a chat is read (chat/service.ts), so a chat
 * never outlives its timer even if this job is late.
 */
import { Queue, Worker } from 'bullmq';
import { config } from '../config';
import { query } from '../db';
import { createRedis } from '../redis';
import { emitToUser } from '../realtime/emit';
import { deleteChat, getParticipants } from '../chat/service';
import { purgeExpiredEvidence } from '../moderation/service';

const QUEUE = 'maintenance';

export async function sweep(): Promise<{ warned: number; deleted: number; purged: number }> {
  // 1. Expiry warnings
  const warned = await query<{ id: string; expires_at: Date }>(
    `UPDATE chats SET expiry_warned_at = now()
      WHERE status = 'active' AND expiry_warned_at IS NULL
        AND expires_at <= now() + make_interval(secs => $1) AND expires_at > now()
      RETURNING id, expires_at`,
    [Math.round(config.chat.warningMs / 1000)],
  );
  for (const chat of warned.rows) {
    for (const p of await getParticipants(chat.id)) {
      emitToUser(p.user_id, 'chat:expiry_warning', { chatId: chat.id, expiresAt: chat.expires_at.toISOString() });
    }
  }

  // 2. Permanent deletion
  const expired = await query<{ id: string }>(`SELECT id FROM chats WHERE expires_at <= now() ORDER BY expires_at LIMIT 500`);
  for (const chat of expired.rows) {
    await deleteChat(chat.id).catch((err) => console.error('[sweep] delete failed', chat.id, err));
  }

  // 3. Moderation copies past their hard retention limit
  const purged = await purgeExpiredEvidence();

  // 4. Housekeeping
  await query(`DELETE FROM sessions WHERE expires_at <= now()`);
  await query(`DELETE FROM admin_sessions WHERE expires_at <= now()`);
  await query(`UPDATE users SET status = 'active', suspended_until = NULL WHERE status = 'suspended' AND suspended_until <= now()`);
  await query(`DELETE FROM volunteer_usage WHERE day < current_date - 30`);

  return { warned: warned.rowCount ?? 0, deleted: expired.rowCount ?? 0, purged };
}

export async function startScheduler(): Promise<() => Promise<void>> {
  const queueConnection = createRedis('bull-queue');
  const workerConnection = createRedis('bull-worker');
  const queue = new Queue(QUEUE, { connection: queueConnection });

  await queue.upsertJobScheduler(
    'sweep',
    { every: config.chat.sweepIntervalMs },
    { name: 'sweep', opts: { removeOnComplete: 50, removeOnFail: 50 } },
  );

  const worker = new Worker(
    QUEUE,
    async (job) => {
      if (job.name !== 'sweep') return;
      const result = await sweep();
      if (result.deleted || result.warned || result.purged) console.log('[sweep]', result);
      return result;
    },
    { connection: workerConnection, concurrency: 1 },
  );
  worker.on('failed', (job, err) => console.error('[sweep] failed', job?.id, err.message));

  return async () => {
    await worker.close();
    await queue.close();
    queueConnection.disconnect();
    workerConnection.disconnect();
  };
}
