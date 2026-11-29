/**
 * IP bans: an account banned for many reports or many banned words is banned
 * together with the IPs it used recently, so it can't come straight back with
 * a new anonymous identity. A ban lasts until a moderator lifts it.
 *
 * Privacy (see migration 008 and the privacy policy):
 *  - IPs are never stored. Only HMAC(server key, IP) is used; for IPv6 the /64
 *    network, since one device rotates through many addresses in it.
 *  - Which IPs an account used recently lives in Redis only, for IP_TRACK_DAYS.
 *  - A ban row holds the IP hash and HMAC(server key, account id), never the id.
 */
import net from 'node:net';
import type { NextFunction, Request, Response } from 'express';
import { config } from '../config';
import { one, query } from '../db';
import { hmac } from '../lib/crypto';
import { HttpError } from '../lib/http';
import { redis } from '../redis';

export type IpBanReason = 'reports' | 'abuse' | 'moderator';

const CACHE_SECONDS = 60;
const seenKey = (userId: string) => `ipseen:${userId}`;
const cacheKey = (hash: string) => `ipban:${hash}`;

/** The part of an address that identifies a connection: IPv4 as is, IPv6 as its /64 network. */
export function ipIdentity(ip: string): string | null {
  let addr = ip.trim().toLowerCase();
  if (addr.startsWith('::ffff:') && net.isIPv4(addr.slice(7))) addr = addr.slice(7);
  if (net.isIPv4(addr)) return addr;
  if (!net.isIPv6(addr)) return null;
  const [head, tail = ''] = addr.split('%')[0].split('::');
  const left = head ? head.split(':') : [];
  const right = addr.includes('::') ? (tail ? tail.split(':') : []) : [];
  const groups = addr.includes('::') ? [...left, ...Array(8 - left.length - right.length).fill('0'), ...right] : left;
  return `${groups.slice(0, 4).map((g) => parseInt(g || '0', 16).toString(16)).join(':')}::/64`;
}

function ipHash(ip: string | undefined): Buffer | null {
  const id = ip ? ipIdentity(ip) : null;
  return id ? hmac(config.keys.identityHmac, `ip-ban:${id}`) : null;
}

function subjectHmac(userId: string): Buffer {
  return hmac(config.keys.identityHmac, `ip-ban-subject:${userId}`);
}

/**
 * The client address behind TRUST_PROXY_HOPS proxies, the way Express computes
 * req.ip, for connections that don't go through Express (Socket.IO).
 */
export function clientIp(remoteAddress: string | undefined, forwardedFor: string | string[] | undefined): string | undefined {
  const forwarded = (Array.isArray(forwardedFor) ? forwardedFor.join(',') : forwardedFor ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const chain = [remoteAddress, ...forwarded.reverse()].filter((a): a is string => Boolean(a));
  return chain[Math.min(config.trustProxyHops, chain.length - 1)];
}

/** Note that this account used this IP (Redis only, expires after IP_TRACK_DAYS). */
export async function rememberIp(userId: string, ip: string | undefined): Promise<void> {
  const hash = ipHash(ip);
  if (!hash) return;
  await redis
    .multi()
    .sadd(seenKey(userId), hash.toString('base64url'))
    .expire(seenKey(userId), config.moderation.ipTrackDays * 86_400)
    .exec();
}

export async function isIpBanned(ip: string | undefined): Promise<boolean> {
  const hash = ipHash(ip);
  if (!hash) return false;
  const key = cacheKey(hash.toString('base64url'));
  const cached = await redis.get(key);
  if (cached !== null) return cached === '1';
  const banned = Boolean(await one(`SELECT 1 FROM ip_bans WHERE ip_hash = $1`, [hash]));
  await redis.set(key, banned ? '1' : '0', 'EX', CACHE_SECONDS);
  return banned;
}

/** Ban every IP this account used recently (plus `currentIp`, if given). Returns how many. */
export async function banIpsOf(userId: string, reason: IpBanReason, currentIp?: string): Promise<number> {
  const seen = await redis.smembers(seenKey(userId));
  const hashes = new Set(seen);
  const current = ipHash(currentIp);
  if (current) hashes.add(current.toString('base64url'));
  if (hashes.size === 0) return 0;
  const subject = subjectHmac(userId);
  for (const h of hashes) {
    await query(`INSERT INTO ip_bans (ip_hash, subject_hmac, reason) VALUES ($1, $2, $3) ON CONFLICT (ip_hash) DO NOTHING`, [
      Buffer.from(h, 'base64url'),
      subject,
      reason,
    ]);
  }
  await redis.del(...[...hashes].map(cacheKey));
  return hashes.size;
}

/** Lift the IP bans that came from this account (when a moderator lifts its ban). */
export async function liftIpBansOf(userId: string): Promise<number> {
  const res = await query<{ ip_hash: Buffer }>(`DELETE FROM ip_bans WHERE subject_hmac = $1 RETURNING ip_hash`, [subjectHmac(userId)]);
  if (res.rows.length) await redis.del(...res.rows.map((r) => cacheKey(r.ip_hash.toString('base64url'))));
  return res.rows.length;
}

/** How many IPs are banned because of this account (for the admin user page). */
export async function ipBanCount(userId: string): Promise<number> {
  const row = await one<{ n: number }>(`SELECT count(*)::int AS n FROM ip_bans WHERE subject_hmac = $1`, [subjectHmac(userId)]);
  return row?.n ?? 0;
}

/**
 * Express middleware: nothing an anonymous user does works from a banned IP
 * (starting or restoring an identity, chatting, the course). The admin area,
 * public settings and health check stay reachable.
 */
export async function refuseBannedIp(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    if (await isIpBanned(req.ip)) return next(new HttpError(403, 'ip_banned'));
    next();
  } catch (err) {
    next(err);
  }
}
