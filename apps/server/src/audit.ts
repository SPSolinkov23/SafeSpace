/** Append-only log of every admin action and every time an admin opens chat content. */
import type { AuthAdmin } from './auth/sessions';
import { query, type Db } from './db';

export type AuditAction =
  | 'admin.login'
  | 'admin.login_failed'
  | 'admin.logout'
  | 'chats.view_open'
  | 'chats.read'
  | 'case.view'
  | 'case.open_chat'
  | 'case.close'
  | 'user.view'
  | 'user.warn'
  | 'user.suspend'
  | 'user.unsuspend'
  | 'user.ban'
  | 'user.unban'
  | 'user.ban_ip'
  | 'volunteer.suspend'
  | 'volunteer.revoke'
  | 'volunteer.reinstate'
  | 'volunteer.view_identity'
  | 'application.view'
  | 'application.approve'
  | 'application.reject';

export async function audit(
  admin: Pick<AuthAdmin, 'id' | 'username'> | { id: null; username: string },
  action: AuditAction,
  target: { type?: string; id?: string | null } = {},
  details: Record<string, unknown> = {},
  db?: Db,
): Promise<void> {
  await query(
    `INSERT INTO admin_audit_log (admin_id, admin_name, action, target_type, target_id, details)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [admin.id, admin.username, action, target.type ?? null, target.id ?? null, JSON.stringify(details)],
    db,
  );
}
