import { describe, expect, it } from 'vitest';
import { failsRatingRule } from '../src/volunteers/rating-rule';

// The defaults: 5 ratings needed, an average below 3 stars removes the badge.
const fails = (ratings: number[]) => failsRatingRule(ratings.reduce((a, b) => a + b, 0), ratings.length, 5, 3);

describe('volunteer rating rule', () => {
  it('never downgrades before 5 ratings, however low', () => {
    expect(fails([])).toBe(false);
    expect(fails([1])).toBe(false);
    expect(fails([1, 1, 1, 1])).toBe(false);
  });

  it('downgrades at 5 ratings when the average is below 3', () => {
    expect(fails([1, 1, 1, 1, 1])).toBe(true);
    expect(fails([2, 3, 3, 3, 3])).toBe(true); // 2.8
  });

  it('keeps the badge at exactly 3 or above', () => {
    expect(fails([3, 3, 3, 3, 3])).toBe(false);
    expect(fails([1, 5, 3, 3, 3])).toBe(false); // exactly 3.0
    expect(fails([5, 5, 5, 5, 5, 1])).toBe(false);
  });

  it('can still downgrade later if the average drops', () => {
    expect(fails([4, 4, 4, 4, 4])).toBe(false); // 4.0
    expect(fails([4, 4, 4, 4, 4, 1, 1, 1, 1, 1])).toBe(true); // 25 / 10 = 2.5
  });
});
