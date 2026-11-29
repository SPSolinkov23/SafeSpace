import { describe, expect, it } from 'vitest';
import { compatible, pairWaiting, type PairingContext, type Waiting } from '../src/matching/pairing';

const NOW = 1_000_000;
const ctx = (overrides: Partial<PairingContext> = {}): PairingContext => ({ avoid: () => false, ...overrides });

function waiting(userId: string, mode: Waiting['mode'], extra: Partial<Waiting> = {}): Waiting {
  return { userId, mode, canHelp: [], needsHelp: [], style: 'listen', joinedAt: NOW, ...extra };
}

const ids = (pairs: Array<[Waiting, Waiting]>) => pairs.map(([a, b]) => [a.userId, b.userId].sort().join('+')).sort();

describe('which modes can meet', () => {
  it('"I need to be heard" meets "I want to listen", and vice versa', () => {
    expect(compatible('talk', 'listen')).toBe(true);
    expect(compatible('listen', 'talk')).toBe(true);
  });

  it('"Free conversation" only meets "Free conversation"', () => {
    expect(compatible('mutual', 'mutual')).toBe(true);
    expect(compatible('mutual', 'talk')).toBe(false);
    expect(compatible('mutual', 'listen')).toBe(false);
  });

  it('two people who both want to be heard (or both want to listen) are not matched', () => {
    expect(compatible('talk', 'talk')).toBe(false);
    expect(compatible('listen', 'listen')).toBe(false);
  });
});

describe('pairing', () => {
  it('pairs a talker with a listener', () => {
    expect(ids(pairWaiting([waiting('t', 'talk'), waiting('l', 'listen')], ctx()))).toEqual(['l+t']);
  });

  it('pairs two people in free conversation', () => {
    expect(ids(pairWaiting([waiting('a', 'mutual'), waiting('b', 'mutual')], ctx()))).toEqual(['a+b']);
  });

  it('never pairs across incompatible modes', () => {
    expect(pairWaiting([waiting('t1', 'talk'), waiting('t2', 'talk'), waiting('m', 'mutual')], ctx())).toEqual([]);
    expect(pairWaiting([waiting('l', 'listen'), waiting('m', 'mutual')], ctx())).toEqual([]);
  });

  it('makes only two-person pairs and never uses anyone twice', () => {
    const people = [
      waiting('t1', 'talk', { joinedAt: NOW - 50 }),
      waiting('t2', 'talk', { joinedAt: NOW - 40 }),
      waiting('l1', 'listen', { joinedAt: NOW - 30 }),
      waiting('m1', 'mutual', { joinedAt: NOW - 20 }),
      waiting('m2', 'mutual', { joinedAt: NOW - 10 }),
      waiting('m3', 'mutual', { joinedAt: NOW }),
    ];
    const pairs = pairWaiting(people, ctx());
    expect(pairs).toHaveLength(2);
    const used = pairs.flat().map((w) => w.userId);
    expect(new Set(used).size).toBe(used.length);
    for (const [a, b] of pairs) expect(compatible(a.mode, b.mode)).toBe(true);
    // The longest-waiting talker gets the only listener; the oldest two mutual people meet.
    expect(ids(pairs)).toEqual(['l1+t1', 'm1+m2']);
  });

  it('prefers the listener whose strengths fit the talker’s topics', () => {
    const talker = waiting('t', 'talk', { needsHelp: ['anxiety', 'loneliness'], joinedAt: NOW - 100 });
    const weak = waiting('l1', 'listen', { canHelp: ['exams'], joinedAt: NOW - 90 });
    const strong = waiting('l2', 'listen', { canHelp: ['anxiety', 'loneliness'], joinedAt: NOW - 10 });
    expect(ids(pairWaiting([talker, weak, strong], ctx()))).toEqual(['l2+t']);
  });

  it('never pairs people who blocked each other', () => {
    const avoid = (a: string, b: string) => [a, b].sort().join() === 'l,t';
    expect(pairWaiting([waiting('t', 'talk'), waiting('l', 'listen')], ctx({ avoid }))).toEqual([]);
  });

  it('matches volunteers with other people first, and with each other only after the wait', () => {
    const volunteers = new Set(['v1', 'v2']);
    const vol = (now: number) => ctx({ isVolunteer: (id) => volunteers.has(id), volunteerPairAfterMs: 60_000, now });
    const two = (a: Waiting['mode'], b: Waiting['mode']) => [waiting('v1', a), waiting('v2', b, { joinedAt: NOW + 1 })];
    // Two volunteers alone, just arrived: no match, in either mode.
    expect(pairWaiting(two('mutual', 'mutual'), vol(NOW + 1000))).toEqual([]);
    expect(pairWaiting(two('talk', 'listen'), vol(NOW + 1000))).toEqual([]);
    // Once the first of them has waited a minute, they are paired rather than left waiting.
    expect(ids(pairWaiting(two('mutual', 'mutual'), vol(NOW + 60_000)))).toEqual(['v1+v2']);
    expect(ids(pairWaiting(two('talk', 'listen'), vol(NOW + 60_000)))).toEqual(['v1+v2']);
    // With a regular person waiting too, the volunteer is paired with them, even after the wait
    // and even when the other volunteer fits the topics better.
    const three = [
      waiting('v1', 'talk', { needsHelp: ['grief'] }),
      waiting('v2', 'listen', { joinedAt: NOW + 1, canHelp: ['grief'] }),
      waiting('u', 'listen', { joinedAt: NOW + 2 }),
    ];
    expect(ids(pairWaiting(three, vol(NOW + 1000)))).toEqual(['u+v1']);
    expect(ids(pairWaiting(three, vol(NOW + 120_000)))).toEqual(['u+v1']);
  });
});
