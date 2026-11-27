import type { Notice, NoticeKind } from '@safespace/shared';
import { one, query, type Db } from '../db';
import { emitToUser } from '../realtime/emit';

export async function addNotice(userId: string, kind: NoticeKind, until: Date | null = null, db?: Db): Promise<void> {
  const row = await one<{ id: string; created_at: Date }>(
    `INSERT INTO user_notices (user_id, kind, until) VALUES ($1, $2, $3) RETURNING id, created_at`,
    [userId, kind, until],
    db,
  );
  if (row) {
    emitToUser(userId, 'account:notice', {
      id: row.id,
      kind,
      until: until?.toISOString() ?? null,
      createdAt: row.created_at.toISOString(),
    });
  }
}

export async function unseenNotices(userId: string): Promise<Notice[]> {
  const res = await query<{ id: string; kind: NoticeKind; until: Date | null; created_at: Date }>(
    `SELECT id, kind, until, created_at FROM user_notices
      WHERE user_id = $1 AND seen_at IS NULL ORDER BY created_at DESC LIMIT 10`,
    [userId],
  );
  return res.rows.map((r) => ({
    id: r.id,
    kind: r.kind,
    until: r.until?.toISOString() ?? null,
    createdAt: r.created_at.toISOString(),
  }));
}

export async function markNoticeSeen(userId: string, noticeId: string): Promise<void> {
  await query(`UPDATE user_notices SET seen_at = now() WHERE id = $1 AND user_id = $2`, [noticeId, userId]);
}
