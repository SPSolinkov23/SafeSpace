/**
 * Volunteer strikes, kept pure so they can be unit-tested.
 *
 * Every time the Trained Volunteer badge is removed (the low-rating rule, a
 * moderator's revoke, or a platform ban) counts as one strike:
 *
 *   strike 1  wait waitDays[0] (7 days), then pass a new quiz   → badge back
 *   strike 2  wait waitDays[1] (30 days), then pass a harder quiz → badge back
 *   strike 3  out of the volunteer programme for good
 *
 * A returning volunteer starts on probation again with a fresh volunteer rating.
 */
import type { QuizSet } from '@safespace/shared';

export interface StrikeRules {
  /** Strikes that end volunteering for good (3). */
  maxStrikes: number;
  /** Days to wait after each strike before the retake quiz, in order ([7, 30]). The last one repeats. */
  waitDays: number[];
}

export interface StrikeStanding {
  /** Out of the volunteer programme for good. */
  banned: boolean;
  /** When the retake quiz opens; null if it is open now (or there is nothing to retake). */
  reapplyAt: Date | null;
  /** Which quiz gets the badge back; null when there is no strike, or when banned. */
  quiz: Exclude<QuizSet, 'standard'> | null;
}

const DAY_MS = 24 * 60 * 60 * 1000;

export function strikeStanding(strikes: number, lastStrikeAt: Date | null, now: Date, rules: StrikeRules): StrikeStanding {
  if (strikes <= 0) return { banned: false, reapplyAt: null, quiz: null };
  if (strikes >= rules.maxStrikes) return { banned: true, reapplyAt: null, quiz: null };
  const days = rules.waitDays[Math.min(strikes, rules.waitDays.length) - 1] ?? 0;
  const opensAt = lastStrikeAt ? new Date(lastStrikeAt.getTime() + days * DAY_MS) : null;
  return {
    banned: false,
    reapplyAt: opensAt && opensAt.getTime() > now.getTime() ? opensAt : null,
    quiz: strikes === 1 ? 'retake' : 'hard',
  };
}
