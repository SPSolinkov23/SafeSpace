/**
 * Pure pairing logic (no I/O) so the child-safety rules can be unit-tested.
 *
 *  ┌──────────────────────────────────────────────────────────────────────┐
 *  │ AGE POOLS                                                            │
 *  │  • Peer chats (random / topic) only ever pair two people from the    │
 *  │    SAME age bracket: under-18 with under-18, adult with adult.       │
 *  │  • An under-18 user can meet an adult ONLY when that adult is a      │
 *  │    certified Trained Volunteer serving the "volunteer" queue.        │
 *  │  • The database enforces the same rule again with a trigger.         │
 *  └──────────────────────────────────────────────────────────────────────┘
 */
import type { AgeBracket, MatchMode, SupportStyle } from '@liberhack/shared';

export interface Waiting {
  userId: string;
  bracket: AgeBracket;
  mode: MatchMode;
  canHelp: string[];
  needsHelp: string[];
  style: SupportStyle;
  joinedAt: number;
}

export interface VolunteerCandidate {
  userId: string;
  bracket: AgeBracket;
  status: 'probation' | 'active';
  canHelp: string[];
  style: SupportStyle;
}

export interface PairingContext {
  now: number;
  topicFallbackMs: number;
  probationWithMinors: boolean;
  /** true when the two must not be matched (a block in either direction, or they just talked). */
  avoid: (a: string, b: string) => boolean;
}

/** The pool rule for peer chats. */
export function samePool(a: Pick<Waiting, 'bracket'>, b: Pick<Waiting, 'bracket'>): boolean {
  return a.bracket === b.bracket;
}

function intersect(a: string[], b: string[]): number {
  return a.filter((t) => b.includes(t)).length;
}

/** How well two people's tags fit: someone's needs met by the other's strengths count most. */
export function topicOverlap(a: Pick<Waiting, 'canHelp' | 'needsHelp'>, b: Pick<Waiting, 'canHelp' | 'needsHelp'>): number {
  return intersect(a.needsHelp, b.canHelp) + intersect(b.needsHelp, a.canHelp) + 0.5 * intersect(a.needsHelp, b.needsHelp);
}

/** A topic search widens to anyone in the pool after waiting long enough. */
export function isWidened(w: Waiting, ctx: Pick<PairingContext, 'now' | 'topicFallbackMs'>): boolean {
  return w.mode === 'topic' && ctx.now - w.joinedAt >= ctx.topicFallbackMs;
}

function acceptsAnyone(w: Waiting, ctx: PairingContext): boolean {
  return w.mode === 'random' || isWidened(w, ctx);
}

/** Pair people waiting in peer pools (random + topic). Oldest waiting first. */
export function pairPeers(waiting: Waiting[], ctx: PairingContext): Array<[Waiting, Waiting]> {
  const queue = waiting.filter((w) => w.mode !== 'volunteer').sort((x, y) => x.joinedAt - y.joinedAt);
  const used = new Set<string>();
  const pairs: Array<[Waiting, Waiting]> = [];

  for (const a of queue) {
    if (used.has(a.userId)) continue;
    let best: Waiting | null = null;
    let bestScore = -Infinity;
    for (const b of queue) {
      if (b.userId === a.userId || used.has(b.userId)) continue;
      if (!samePool(a, b)) continue;
      if (ctx.avoid(a.userId, b.userId)) continue;
      const overlap = topicOverlap(a, b);
      if (overlap === 0 && !(acceptsAnyone(a, ctx) && acceptsAnyone(b, ctx))) continue;
      // Prefer topic fit, then the same support style, then whoever has waited longest.
      const score = overlap * 100 + (a.style === b.style ? 10 : 0) - (b.joinedAt - a.joinedAt) / 1e9;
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

/** Can this volunteer take this person's chat? */
export function volunteerMayServe(v: VolunteerCandidate, seeker: Waiting, ctx: PairingContext): boolean {
  if (v.bracket !== 'adult') return false;
  if (v.status !== 'active' && v.status !== 'probation') return false;
  if (v.userId === seeker.userId) return false;
  if (seeker.bracket === 'under18' && v.status === 'probation' && !ctx.probationWithMinors) return false;
  if (ctx.avoid(v.userId, seeker.userId)) return false;
  return true;
}

/** Pair people who asked for "Trained Volunteer only" with available volunteers. */
export function pairWithVolunteers(
  seekers: Waiting[],
  volunteers: VolunteerCandidate[],
  ctx: PairingContext,
): Array<{ seeker: Waiting; volunteer: VolunteerCandidate }> {
  const queue = seekers.filter((s) => s.mode === 'volunteer').sort((x, y) => x.joinedAt - y.joinedAt);
  const busy = new Set<string>(queue.map((s) => s.userId));
  const pairs: Array<{ seeker: Waiting; volunteer: VolunteerCandidate }> = [];

  for (const seeker of queue) {
    let best: VolunteerCandidate | null = null;
    let bestScore = -Infinity;
    for (const v of volunteers) {
      if (busy.has(v.userId) || !volunteerMayServe(v, seeker, ctx)) continue;
      const score = intersect(seeker.needsHelp, v.canHelp) * 100 + (seeker.style === v.style ? 10 : 0) + (v.status === 'active' ? 1 : 0);
      if (score > bestScore) {
        best = v;
        bestScore = score;
      }
    }
    if (best) {
      busy.add(best.userId);
      pairs.push({ seeker, volunteer: best });
    }
  }
  return pairs;
}
