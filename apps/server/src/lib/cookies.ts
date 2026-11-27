import type { CookieOptions, Response } from 'express';
import { config } from '../config';

export const USER_COOKIE = 'ss_session';
export const ADMIN_COOKIE = 'ss_admin';

export function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    const name = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    if (!name) continue;
    try {
      out[name] = decodeURIComponent(value);
    } catch {
      out[name] = value;
    }
  }
  return out;
}

function baseOptions(maxAgeMs: number, sameSite: CookieOptions['sameSite']): CookieOptions {
  return { httpOnly: true, secure: config.cookieSecure, sameSite, path: '/', maxAge: maxAgeMs };
}

export function setUserCookie(res: Response, token: string): void {
  res.cookie(USER_COOKIE, token, baseOptions(config.sessions.userTtlDays * 86_400_000, 'lax'));
}

export function setAdminCookie(res: Response, token: string): void {
  res.cookie(ADMIN_COOKIE, token, baseOptions(config.sessions.adminTtlHours * 3_600_000, 'strict'));
}

export function clearCookie(res: Response, name: string): void {
  res.clearCookie(name, { path: '/', httpOnly: true, secure: config.cookieSecure });
}
