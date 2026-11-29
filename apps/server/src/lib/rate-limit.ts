/**
 * Fixed-window rate limiting in Redis.
 *
 * IP addresses are never stored as-is: they are hashed with a secret salt that
 * changes every day, and the hash only lives in Redis until the window
 * expires. (The one exception: an account banned for serious abuse is also banned
 * by a keyed hash of its IPs, see moderation/ip-bans.ts. No IP itself is ever stored.)
 */
import type { NextFunction, Request, Response } from 'express';
import { config } from '../config';
import { redis } from '../redis';
import { sha256 } from './crypto';
import { HttpError } from './http';

export interface LimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

export async function hitLimit(bucket: string, key: string, limit: number, windowSeconds: number): Promise<LimitResult> {
  const redisKey = `rl:${bucket}:${key}`;
  const results = await redis.multi().incr(redisKey).expire(redisKey, windowSeconds, 'NX').ttl(redisKey).exec();
  const count = Number(results?.[0]?.[1] ?? 0);
  const ttl = Number(results?.[2]?.[1] ?? windowSeconds);
  return { allowed: count <= limit, retryAfterSeconds: Math.max(ttl, 1) };
}

export function anonymousIpKey(ip: string | undefined): string {
  const day = new Date().toISOString().slice(0, 10);
  return sha256(`${config.keys.rateLimitSalt}|${day}|${ip ?? 'unknown'}`).toString('base64url').slice(0, 32);
}

/** Express middleware: limit per (hashed) client IP. */
export function limitByIp(bucket: string, limit: number, windowSeconds: number) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    const result = await hitLimit(bucket, anonymousIpKey(req.ip), limit, windowSeconds);
    if (!result.allowed) return next(new HttpError(429, 'rate_limited', { retryAfter: result.retryAfterSeconds }));
    next();
  };
}
