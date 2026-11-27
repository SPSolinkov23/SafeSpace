/**
 * Opaque session tokens. The browser holds a random token in an httpOnly
 * cookie; the database only stores its SHA-256 hash (no IP, no user agent).
 */
import { config } from '../config';
import { query, one, type Db } from '../db';
import { randomToken, sha256 } from '../lib/crypto';
import type { AgeBracket } from '@liberhack/shared';

export interface AuthUser {
  id: string;
  ageBracket: AgeBracket;
  status: 'active' | 'suspended' | 'banned';
  suspendedUntil: Date | null;
}

export interface AuthAdmin {
  id: string;
  username: string;
  role: 'moderator' | 'admin';
}

export async function createUserSession(userId: string, db?: Db): Promise<string> {
  const token = randomToken();
  await query(
    `INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + make_interval(days => $3))`,
    [sha256(token), userId, config.sessions.userTtlDays],
    db,
  );
  return token;
}

export async function userFromSession(token: string | undefined): Promise<AuthUser | null> {
  if (!token) return null;
  const row = await one<{ id: string; age_bracket: AgeBracket; status: AuthUser['status']; suspended_until: Date | null }>(
    `SELECT u.id, u.age_bracket, u.status, u.suspended_until
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [sha256(token)],
  );
  if (!row) return null;
  let { status, suspended_until } = row;
  if (status === 'suspended' && suspended_until && suspended_until <= new Date()) {
    await query(`UPDATE users SET status = 'active', suspended_until = NULL WHERE id = $1 AND status = 'suspended'`, [row.id]);
    status = 'active';
    suspended_until = null;
  }
  return { id: row.id, ageBracket: row.age_bracket, status, suspendedUntil: suspended_until };
}

export async function destroyUserSession(token: string | undefined): Promise<void> {
  if (token) await query(`DELETE FROM sessions WHERE token_hash = $1`, [sha256(token)]);
}

export async function destroyAllUserSessions(userId: string, db?: Db): Promise<void> {
  await query(`DELETE FROM sessions WHERE user_id = $1`, [userId], db);
}

export async function createAdminSession(adminId: string): Promise<string> {
  const token = randomToken();
  await query(
    `INSERT INTO admin_sessions (token_hash, admin_id, expires_at) VALUES ($1, $2, now() + make_interval(hours => $3))`,
    [sha256(token), adminId, config.sessions.adminTtlHours],
  );
  return token;
}

export async function adminFromSession(token: string | undefined): Promise<AuthAdmin | null> {
  if (!token) return null;
  const row = await one<{ id: string; username: string; role: AuthAdmin['role'] }>(
    `SELECT a.id, a.username, a.role
       FROM admin_sessions s JOIN admins a ON a.id = s.admin_id
      WHERE s.token_hash = $1 AND s.expires_at > now() AND a.disabled_at IS NULL`,
    [sha256(token)],
  );
  return row ? { id: row.id, username: row.username, role: row.role } : null;
}

export async function destroyAdminSession(token: string | undefined): Promise<void> {
  if (token) await query(`DELETE FROM admin_sessions WHERE token_hash = $1`, [sha256(token)]);
}
