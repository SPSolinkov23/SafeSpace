import type { MatchMode } from '@safespace/shared';

/** Redis keys used by matching. Everything here is ephemeral. */
export const keys = {
  /** Sorted set of people waiting in one mode (talk / listen / mutual), scored by join time. */
  queue: (mode: MatchMode) => `mq:${mode}`,
  /** JSON description of a waiting person. */
  entry: (userId: string) => `mq:entry:${userId}`,
  /** Matcher lock so only one instance pairs people at a time. */
  matcherLock: 'lock:matcher',
  /** Last partner, to avoid instantly re-matching the same two people. */
  lastPartner: (userId: string) => `mq:last:${userId}`,
};

export const ENTRY_TTL_SECONDS = 2 * 60 * 60;
