import { describe, expect, it } from 'vitest';
import {
  pairPeers,
  pairWithVolunteers,
  volunteerMayServe,
  type PairingContext,
  type VolunteerCandidate,
  type Waiting,
} from '../src/matching/pairing';

const NOW = 1_000_000;

function ctx(overrides: Partial<PairingContext> = {}): PairingContext {
  return { now: NOW, topicFallbackMs: 90_000, probationWithMinors: false, avoid: () => false, ...overrides };
}

function waiting(userId: string, bracket: Waiting['bracket'], extra: Partial<Waiting> = {}): Waiting {
  return { userId, bracket, mode: 'random', canHelp: [], needsHelp: [], style: 'listen', joinedAt: NOW - 1000, ...extra };
}

function volunteer(userId: string, extra: Partial<VolunteerCandidate> = {}): VolunteerCandidate {
  return { userId, bracket: 'adult', status: 'active', canHelp: [], style: 'listen', ...extra };
}

describe('age pools (peer chats)', () => {
  it('never pairs an under-18 user with an adult', () => {
    const pairs = pairPeers([waiting('teen', 'under18'), waiting('adult', 'adult')], ctx());
    expect(pairs).toEqual([]);
  });

  it('never mixes pools even with many people waiting', () => {
    const people = [
      ...Array.from({ length: 7 }, (_, i) => waiting(`t${i}`, 'under18', { joinedAt: NOW - i * 10 })),
      ...Array.from({ length: 6 }, (_, i) => waiting(`a${i}`, 'adult', { joinedAt: NOW - i * 7 })),
    ];
    const pairs = pairPeers(people, ctx());
    expect(pairs.length).toBe(6); // 3 teen pairs + 3 adult pairs, one teen left waiting
    for (const [x, y] of pairs) expect(x.bracket).toBe(y.bracket);
  });

  it('pairs two under-18 users', () => {
    expect(pairPeers([waiting('t1', 'under18'), waiting('t2', 'under18')], ctx())).toHaveLength(1);
  });

  it('never pairs people who blocked each other', () => {
    const avoid = (a: string, b: string) => [a, b].sort().join() === 'a1,a2';
    expect(pairPeers([waiting('a1', 'adult'), waiting('a2', 'adult')], ctx({ avoid }))).toEqual([]);
  });

  it('ignores people waiting for a volunteer', () => {
    expect(pairPeers([waiting('a1', 'adult', { mode: 'volunteer' }), waiting('a2', 'adult')], ctx())).toEqual([]);
  });
});

describe('topic matching', () => {
  it('requires a shared topic before the fallback delay', () => {
    const a = waiting('a1', 'adult', { mode: 'topic', needsHelp: ['breakups'] });
    const b = waiting('a2', 'adult', { mode: 'topic', canHelp: ['exams'] });
    expect(pairPeers([a, b], ctx())).toEqual([]);
  });

  it('matches needs with strengths', () => {
    const a = waiting('a1', 'adult', { mode: 'topic', needsHelp: ['breakups'] });
    const b = waiting('a2', 'adult', { mode: 'topic', canHelp: ['breakups'] });
    expect(pairPeers([a, b], ctx())).toHaveLength(1);
  });

  it('widens to anyone in the pool after the fallback delay', () => {
    const a = waiting('a1', 'adult', { mode: 'topic', needsHelp: ['breakups'], joinedAt: NOW - 120_000 });
    const b = waiting('a2', 'adult', { mode: 'random' });
    expect(pairPeers([a, b], ctx())).toHaveLength(1);
  });

  it('prefers the better topic fit', () => {
    const seeker = waiting('a0', 'adult', { mode: 'topic', needsHelp: ['anxiety', 'loneliness'], joinedAt: NOW - 5000 });
    const weak = waiting('a1', 'adult', { mode: 'random', canHelp: ['anxiety'] });
    const strong = waiting('a2', 'adult', { mode: 'random', canHelp: ['anxiety', 'loneliness'] });
    const [[first, second]] = pairPeers([seeker, weak, strong], ctx());
    expect([first.userId, second.userId]).toEqual(['a0', 'a2']);
  });
});

describe('volunteer pairing', () => {
  it('lets a certified adult volunteer serve an under-18 user', () => {
    const seeker = waiting('teen', 'under18', { mode: 'volunteer' });
    const pairs = pairWithVolunteers([seeker], [volunteer('v1')], ctx());
    expect(pairs).toHaveLength(1);
  });

  it('refuses a "volunteer" who is not an adult', () => {
    const seeker = waiting('teen', 'under18', { mode: 'volunteer' });
    expect(volunteerMayServe(volunteer('v1', { bracket: 'under18' }), seeker, ctx())).toBe(false);
  });

  it('keeps volunteers on probation away from minors unless configured', () => {
    const seeker = waiting('teen', 'under18', { mode: 'volunteer' });
    const v = volunteer('v1', { status: 'probation' });
    expect(pairWithVolunteers([seeker], [v], ctx())).toEqual([]);
    expect(pairWithVolunteers([seeker], [v], ctx({ probationWithMinors: true }))).toHaveLength(1);
    expect(pairWithVolunteers([waiting('adult', 'adult', { mode: 'volunteer' })], [v], ctx())).toHaveLength(1);
  });

  it('gives each volunteer one person at a time, oldest waiting first', () => {
    const s1 = waiting('s1', 'adult', { mode: 'volunteer', joinedAt: NOW - 9000 });
    const s2 = waiting('s2', 'under18', { mode: 'volunteer', joinedAt: NOW - 1000 });
    const pairs = pairWithVolunteers([s2, s1], [volunteer('v1')], ctx());
    expect(pairs.map((p) => p.seeker.userId)).toEqual(['s1']);
  });

  it('never pairs a volunteer with themselves or someone who blocked them', () => {
    const self = waiting('v1', 'adult', { mode: 'volunteer' });
    expect(pairWithVolunteers([self], [volunteer('v1')], ctx())).toEqual([]);
    const blocked = waiting('s1', 'adult', { mode: 'volunteer' });
    expect(pairWithVolunteers([blocked], [volunteer('v1')], ctx({ avoid: () => true }))).toEqual([]);
  });
});
