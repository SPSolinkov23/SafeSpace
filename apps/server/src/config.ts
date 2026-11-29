/**
 * All server configuration comes from environment variables (see .env.example
 * at the repository root). Every value has a development default; in
 * production the encryption keys are required.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const rootEnv = path.resolve(import.meta.dirname, '../../../.env');
if (fs.existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const env = process.env;
const isProd = env.NODE_ENV === 'production';

function int(name: string, fallback: number): number {
  const raw = env[name];
  if (raw === undefined || raw === '') return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n)) throw new Error(`${name} must be a number`);
  return n;
}

function bool(name: string, fallback: boolean): boolean {
  const raw = env[name];
  if (raw === undefined || raw === '') return fallback;
  return raw === 'true' || raw === '1';
}

function key(name: string): Buffer {
  const raw = env[name];
  if (raw) {
    const buf = Buffer.from(raw, 'base64');
    if (buf.length !== 32) throw new Error(`${name} must be 32 bytes, base64-encoded`);
    return buf;
  }
  if (isProd) throw new Error(`${name} is required in production`);
  // Stable development key so data survives restarts. NEVER used in production.
  return crypto.createHash('sha256').update(`safespace-development-only:${name}`).digest();
}

const missingKeys = ['DATA_ENCRYPTION_KEY', 'IDENTITY_ENCRYPTION_KEY', 'IDENTITY_HMAC_KEY', 'RATE_LIMIT_SALT'].filter((k) => !env[k]);
if (missingKeys.length && !isProd) {
  console.warn(`[config] Using development keys for: ${missingKeys.join(', ')}. Set them in .env before deploying.`);
}

export const config = {
  isProd,
  port: int('PORT', 4000),
  webOrigins: (env.WEB_ORIGIN ?? 'http://localhost:3000')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  databaseUrl: env.DATABASE_URL ?? 'postgres://safespace:safespace@localhost:5432/safespace',
  databasePoolMax: int('DATABASE_POOL_MAX', 10),
  redisUrl: env.REDIS_URL ?? 'redis://localhost:6379',
  cookieSecure: bool('COOKIE_SECURE', isProd),
  trustProxyHops: int('TRUST_PROXY_HOPS', 1),
  runWorker: bool('RUN_WORKER', true),
  /** New anonymous identities per (hashed) IP per hour. */
  startLimitPerHour: int('START_LIMIT_PER_HOUR', 10),

  keys: {
    data: key('DATA_ENCRYPTION_KEY'),
    identity: key('IDENTITY_ENCRYPTION_KEY'),
    identityHmac: key('IDENTITY_HMAC_KEY'),
    rateLimitSalt: env.RATE_LIMIT_SALT || (isProd ? '' : 'safespace-development-salt'),
  },

  turnstileSecret: env.TURNSTILE_SECRET_KEY || null,

  sessions: {
    userTtlDays: int('SESSION_TTL_DAYS', 30),
    adminTtlHours: int('ADMIN_SESSION_TTL_HOURS', 8),
  },

  chat: {
    inactivityMs: int('CHAT_INACTIVITY_MINUTES', 300) * 60_000,
    warningMs: int('CHAT_EXPIRY_WARNING_MINUTES', 30) * 60_000,
    sweepIntervalMs: int('SWEEP_INTERVAL_SECONDS', 60) * 1000,
    maxLength: int('MESSAGE_MAX_LENGTH', 2000),
    // Ages are unknown, so every chat gets the stricter (child-safe) filter rules unless set to normal.
    strictFilters: (env.FILTER_MODE ?? 'strict') !== 'normal',
  },

  matching: {
    disconnectGraceMs: int('DISCONNECT_GRACE_SECONDS', 20) * 1000,
    /**
     * Seconds after a chat during which the same two people are not matched
     * again (only each person's most recent partner counts). 0 = off: they can
     * be matched again straight away. Blocks always apply.
     */
    rematchCooldownSeconds: int('REMATCH_COOLDOWN_SECONDS', 0),
    /**
     * Volunteers are matched with other people first. After this many seconds of
     * waiting, two volunteers may be paired with each other, so nobody waits forever.
     */
    volunteerPairAfterSeconds: int('VOLUNTEER_PAIR_AFTER_SECONDS', 60),
  },

  moderation: {
    maxRetentionDays: int('MODERATION_MAX_RETENTION_DAYS', 30),
    reportSuspendThreshold: int('REPORT_SUSPEND_THRESHOLD', 3),
    reportWindowDays: int('REPORT_WINDOW_DAYS', 7),
    autoSuspendHours: int('AUTO_SUSPEND_HOURS', 24),
    /** Distinct reporters within IP_BAN_REPORT_WINDOW_DAYS that get the account banned together with its IP. */
    ipBanReporters: int('IP_BAN_REPORTERS', 5),
    ipBanReportWindowDays: int('IP_BAN_REPORT_WINDOW_DAYS', 30),
    /** Messages blocked for banned words (within ABUSE_WINDOW_DAYS): sent for review at the first number, banned with the IP at the second. */
    abuseReviewAt: int('ABUSE_REVIEW_AT', 3),
    abuseBanAt: int('ABUSE_BAN_AT', 10),
    abuseWindowDays: int('ABUSE_WINDOW_DAYS', 7),
    /** How long an account's recent IPs (as keyed hashes, in Redis only) are kept, to know which to ban. */
    ipTrackDays: int('IP_TRACK_DAYS', 7),
  },

  volunteers: {
    probationChats: int('VOLUNTEER_PROBATION_CHATS', 10),
    quizPassPercent: int('QUIZ_PASS_PERCENT', 80),
    quizRetryCooldownMinutes: int('QUIZ_RETRY_COOLDOWN_MINUTES', 60),
    /** Volunteer ratings needed before a low average can remove the badge. */
    minRatings: int('VOLUNTEER_MIN_RATINGS', 5),
    /** An average below this (out of 5 stars) removes the badge, once minRatings is reached. */
    minAverageRating: int('VOLUNTEER_MIN_AVERAGE_RATING', 3),
    /** Pass mark for the harder quiz taken after a second strike. */
    hardQuizPassPercent: int('QUIZ_HARD_PASS_PERCENT', 90),
    /**
     * Strikes (each time the badge is removed): after the first, a new quiz after
     * VOLUNTEER_STRIKE1_WAIT_DAYS; after the second, a harder one after
     * VOLUNTEER_STRIKE2_WAIT_DAYS; at VOLUNTEER_MAX_STRIKES, out for good.
     */
    maxStrikes: int('VOLUNTEER_MAX_STRIKES', 3),
    strikeWaitDays: [int('VOLUNTEER_STRIKE1_WAIT_DAYS', 7), int('VOLUNTEER_STRIKE2_WAIT_DAYS', 30)],
  },
};

if (isProd && !config.keys.rateLimitSalt) throw new Error('RATE_LIMIT_SALT is required in production');
if (isProd && !config.turnstileSecret) {
  console.warn('[config] TURNSTILE_SECRET_KEY is not set: signup is NOT protected by a captcha.');
}

export type Config = typeof config;
