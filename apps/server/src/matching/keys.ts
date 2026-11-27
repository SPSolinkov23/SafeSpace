import type { AgeBracket } from '@liberhack/shared';

/** Redis keys used by matching. Everything here is ephemeral. */
export const keys = {
  /** Sorted set of people waiting in a peer pool, scored by join time. One pool per age bracket. */
  pool: (bracket: AgeBracket) => `mq:pool:${bracket}`,
  /** Sorted set of people (any bracket) waiting for a Trained Volunteer. */
  volunteerQueue: 'mq:volunteer',
  /** JSON description of a waiting person. */
  entry: (userId: string) => `mq:entry:${userId}`,
  /** Volunteers who are online and switched to "available". */
  availableVolunteers: 'vol:available',
  /** Matcher lock so only one instance pairs people at a time. */
  matcherLock: 'lock:matcher',
  /** Last partner, to avoid instantly re-matching the same two people. */
  lastPartner: (userId: string) => `mq:last:${userId}`,
};

export const ENTRY_TTL_SECONDS = 2 * 60 * 60;
