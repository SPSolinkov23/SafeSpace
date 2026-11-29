import type { NextFunction, Request, Response } from 'express';
import { config } from '../config';
import { HttpError } from '../lib/http';
import { ADMIN_COOKIE, USER_COOKIE, clearCookie, parseCookies } from '../lib/cookies';
import { adminFromSession, userFromSession, type AuthAdmin, type AuthUser } from './sessions';
import { rememberIp } from '../moderation/ip-bans';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      cookies?: Record<string, string>;
      user?: AuthUser;
      admin?: AuthAdmin;
    }
  }
}

export function cookieParser(req: Request, _res: Response, next: NextFunction): void {
  req.cookies = parseCookies(req.headers.cookie);
  next();
}

export function isAllowedOrigin(origin: string | undefined): boolean {
  return !origin || config.webOrigins.includes(origin);
}

/**
 * CSRF defence: state-changing requests must come from our own pages.
 * (Cookies are also SameSite, and every write expects a JSON body.)
 */
export function originCheck(req: Request, _res: Response, next: NextFunction): void {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next();
  if (!isAllowedOrigin(req.headers.origin)) return next(new HttpError(403, 'forbidden'));
  next();
}

export async function requireUser(req: Request, res: Response, next: NextFunction): Promise<void> {
  const user = await userFromSession(req.cookies?.[USER_COOKIE]);
  if (!user) {
    clearCookie(res, USER_COOKIE);
    return next(new HttpError(401, 'unauthorized'));
  }
  if (user.status === 'banned') {
    clearCookie(res, USER_COOKIE);
    return next(new HttpError(403, 'account_banned'));
  }
  // Kept briefly (a keyed hash, in Redis), so a ban can include the IP. See moderation/ip-bans.ts.
  await rememberIp(user.id, req.ip);
  req.user = user;
  next();
}

/** Like requireUser, but suspended accounts are refused (used for chatting). */
export async function requireActiveUser(req: Request, res: Response, next: NextFunction): Promise<void> {
  await requireUser(req, res, (err?: unknown) => {
    if (err) return next(err);
    if (req.user!.status === 'suspended') {
      return next(new HttpError(403, 'account_suspended', { until: req.user!.suspendedUntil?.toISOString() ?? null }));
    }
    next();
  });
}

export function requireAdmin(role: AuthAdmin['role'] = 'moderator') {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const admin = await adminFromSession(req.cookies?.[ADMIN_COOKIE]);
    if (!admin) {
      clearCookie(res, ADMIN_COOKIE);
      return next(new HttpError(401, 'unauthorized'));
    }
    if (role === 'admin' && admin.role !== 'admin') return next(new HttpError(403, 'forbidden'));
    req.admin = admin;
    next();
  };
}
