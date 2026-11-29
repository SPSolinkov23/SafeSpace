/**
 * Pure pairing logic (no I/O), unit-tested in test/pairing.test.ts.
 *
 *  ┌──────────────────────────────────────────────────────────────────────┐
 *  │ THREE MODES, ALWAYS ONE-ON-ONE                                       │
 *  │  talk   ("I need to be heard")          ↔ listen                     │
 *  │  listen ("I want to listen to someone") ↔ talk                       │
 *  │  mutual ("Free conversation")           ↔ mutual                     │
 *  │ Each pair is exactly two people; nobody is ever in two pairs.        │
 *  └──────────────────────────────────────────────────────────────────────┘
 */
import { PARTNER_MODE, type MatchMode, type SupportStyle } from '@safespace/shared';

export interface Waiting {
  userId: string;
  mode: MatchMode;
  canHelp: string[];
  needsHelp: string[];
  style: SupportStyle;
  joinedAt: number;
}

export interface PairingContext {
  /** true when the two must not be matched (a block in either direction, or an optional re-match cooldown). */
  avoid: (a: string, b: string) => boolean;
  /** true for someone holding the volunteer badge. Volunteers are matched with other people first. */
  isVolunteer?: (userId: string) => boolean;
  /**
   * How long (ms) before two volunteers may be paired with each other, so a volunteer
   * who finds only other volunteers waiting is not stuck. Counted from whichever of the two joined first.
   */
  volunteerPairAfterMs?: number;
  /** The current time (ms), for the volunteer wait. */
  now?: number;
}

/**
 * Two volunteers are not paired with each other until one of them has waited
 * `afterMs`; any other pair is always allowed.
 */
export function volunteerPairAllowed(a: Waiting, b: Waiting, bothVolunteers: boolean, now: number, afterMs: number): boolean {
  return !bothVolunteers || now - Math.min(a.joinedAt, b.joinedAt) >= afterMs;
}

/** Can these two modes be matched with each other? */
export function compatible(a: MatchMode, b: MatchMode): boolean {
  return PARTNER_MODE[a] === b;
}

function intersect(a: string[], b: string[]): number {
  return a.filter((t) => b.includes(t)).length;
}

/** How well two people fit: the talker's needs met by the listener's strengths count most. */
export function fitScore(a: Waiting, b: Waiting): number {
  const talker = a.mode === 'talk' ? a : b.mode === 'talk' ? b : null;
  const listener = talker === a ? b : talker === b ? a : null;
  const topics =
    talker && listener
      ? intersect(talker.needsHelp, listener.canHelp)
      : intersect(a.needsHelp, b.canHelp) + intersect(b.needsHelp, a.canHelp) + 0.5 * intersect(a.needsHelp, b.needsHelp);
  return topics * 10 + (a.style === b.style ? 1 : 0);
}

/**
 * Pair everyone who can be paired. People are served oldest-first; among the
 * compatible candidates the best topic fit wins, then whoever waited longest.
 */
export function pairWaiting(waiting: Waiting[], ctx: PairingContext): Array<[Waiting, Waiting]> {
  const isVolunteer = ctx.isVolunteer ?? (() => false);
  const now = ctx.now ?? Date.now();
  const afterMs = ctx.volunteerPairAfterMs ?? 0;
  const queue = [...waiting].sort((x, y) => x.joinedAt - y.joinedAt);
  const used = new Set<string>();
  const pairs: Array<[Waiting, Waiting]> = [];

  for (const a of queue) {
    if (used.has(a.userId)) continue;
    let best: Waiting | null = null;
    let bestScore = -Infinity;
    for (const b of queue) {
      if (b.userId === a.userId || used.has(b.userId)) continue;
      if (!compatible(a.mode, b.mode)) continue;
      if (ctx.avoid(a.userId, b.userId)) continue;
      const bothVolunteers = isVolunteer(a.userId) && isVolunteer(b.userId);
      if (!volunteerPairAllowed(a, b, bothVolunteers, now, afterMs)) continue;
      // Even once allowed, anyone else who fits beats another volunteer.
      const score = fitScore(a, b) - (bothVolunteers ? 1e6 : 0) - (b.joinedAt - queue[0].joinedAt) / 1e12;
      if (score > bestScore) {
        best = b;
        bestScore = score;
      }
    }
    if (best) {
      used.add(a.userId);
      used.add(best.userId);
      pairs.push([a, best]);
    }
  }
  return pairs;
}
