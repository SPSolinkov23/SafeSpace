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
  /** true when the two must not be matched (a block in either direction, or they just talked). */
  avoid: (a: string, b: string) => boolean;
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
      const score = fitScore(a, b) - (b.joinedAt - queue[0].joinedAt) / 1e12;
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
