import { describe, expect, it } from 'vitest';
import { strikeStanding } from '../src/volunteers/strikes';

const RULES = { maxStrikes: 3, waitDays: [7, 30] };
const DAY = 24 * 60 * 60 * 1000;
const STRUCK = new Date('2026-11-01T12:00:00Z');
const after = (days: number) => new Date(STRUCK.getTime() + days * DAY);

describe('volunteer strikes', () => {
  it('no strike: nothing to wait for or retake', () => {
    expect(strikeStanding(0, null, after(0), RULES)).toEqual({ banned: false, reapplyAt: null, quiz: null });
  });

  it('first strike: a new quiz after 7 days', () => {
    expect(strikeStanding(1, STRUCK, after(6.9), RULES)).toEqual({ banned: false, reapplyAt: after(7), quiz: 'retake' });
    expect(strikeStanding(1, STRUCK, after(7), RULES)).toEqual({ banned: false, reapplyAt: null, quiz: 'retake' });
  });

  it('second strike: a harder quiz after 30 days', () => {
    expect(strikeStanding(2, STRUCK, after(29), RULES)).toEqual({ banned: false, reapplyAt: after(30), quiz: 'hard' });
    expect(strikeStanding(2, STRUCK, after(30), RULES)).toEqual({ banned: false, reapplyAt: null, quiz: 'hard' });
  });

  it('third strike: out for good, however long ago', () => {
    expect(strikeStanding(3, STRUCK, after(1), RULES)).toEqual({ banned: true, reapplyAt: null, quiz: null });
    expect(strikeStanding(3, STRUCK, after(3650), RULES)).toEqual({ banned: true, reapplyAt: null, quiz: null });
    expect(strikeStanding(4, STRUCK, after(1), RULES).banned).toBe(true);
  });

  it('follows the configured limits', () => {
    const lenient = { maxStrikes: 4, waitDays: [1, 2] };
    expect(strikeStanding(3, STRUCK, after(1), lenient)).toEqual({ banned: false, reapplyAt: after(2), quiz: 'hard' });
  });
});
