/**
 * The automatic volunteer-downgrade rule, kept pure so it can be unit-tested:
 * once a volunteer has at least `minRatings` ratings (received while acting as
 * the volunteer), an average strictly below `minAverage` removes the badge.
 */
export function failsRatingRule(ratingSum: number, ratingCount: number, minRatings: number, minAverage: number): boolean {
  if (ratingCount < minRatings || ratingCount === 0) return false;
  return ratingSum / ratingCount < minAverage;
}
