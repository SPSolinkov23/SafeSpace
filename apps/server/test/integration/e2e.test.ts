/**
 * End-to-end test against real PostgreSQL + Redis (docker compose up -d postgres redis):
 *
 *   npm run test:integration -w @liberhack/server
 *
 * Boots the API + Socket.IO in-process on a random port and drives it like
 * browsers would. Uses unique usernames, so it can run against a dev database.
 */
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { io as connect, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, SendResult, ServerToClientEvents } from '@liberhack/shared';
import { createApp } from '../../src/app';
import { createIo } from '../../src/realtime/io';
import { migrate } from '../../src/migrate';
import { pool, query, one } from '../../src/db';
import { redis } from '../../src/redis';
import { sweep } from '../../src/jobs/scheduler';
import { runMatcher } from '../../src/matching/queue';
import { accessKeyHash, recoveryCode } from '../../src/lib/crypto';
import { totp, generateTotpSecret } from '../../src/lib/totp';
import { createAdmin } from '../../src/scripts/create-admin';

type ClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

const run = Date.now().toString(36);
let server: http.Server;
let base = '';
const sockets: ClientSocket[] = [];

class Browser {
  cookie = '';
  socket!: ClientSocket;
  constructor(public name: string) {}

  async api(method: string, path: string, body?: unknown) {
    const res = await fetch(`${base}/api${path}`, {
      method,
      headers: { 'content-type': 'application/json', cookie: this.cookie },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    for (const c of res.headers.getSetCookie()) {
      const pair = c.split(';')[0];
      if (pair.endsWith('=')) continue;
      if (pair.startsWith('lh_session=') || pair.startsWith('lh_admin=')) this.cookie = pair;
    }
    return { status: res.status, data: (await res.json().catch(() => ({}))) as any };
  }

  async connect() {
    this.socket = connect(base, { transports: ['websocket'], extraHeaders: { cookie: this.cookie } });
    sockets.push(this.socket);
    await new Promise<void>((resolve, reject) => {
      this.socket.once('connect', () => resolve());
      this.socket.once('connect_error', reject);
    });
  }

  next<E extends keyof ServerToClientEvents>(event: E, timeoutMs = 3000): Promise<Parameters<ServerToClientEvents[E]>[0]> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`${this.name}: timed out waiting for ${event}`)), timeoutMs);
      (this.socket.once as any)(event, (data: any) => {
        clearTimeout(timer);
        resolve(data);
      });
    });
  }

  join(mode: 'random' | 'topic' | 'volunteer') {
    return new Promise<any>((resolve) => this.socket.emit('queue:join', { mode }, resolve));
  }

  send(chatId: string, text: string, confirm = false) {
    return new Promise<SendResult>((resolve) => this.socket.emit('chat:send', { chatId, text, confirm }, resolve));
  }
}

async function userId(b: Browser): Promise<string> {
  const me = await b.api('GET', '/me');
  const row = await one<{ user_id: string }>(`SELECT user_id FROM profiles WHERE handle = $1`, [me.data.profile.handle]);
  return row!.user_id;
}

async function signup(name: string, ageBracket: 'under18' | 'adult', canHelp: string[] = [], needsHelp: string[] = []) {
  const b = new Browser(name);
  const res = await b.api('POST', '/auth/start', { ageBracket, acceptTerms: true });
  expect(res.status, JSON.stringify(res.data)).toBe(201);
  const profile = await b.api('PUT', '/me/profile', { canHelp, needsHelp, style: 'listen' });
  expect(profile.status).toBe(200);
  await b.connect();
  return b;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

let A: Browser, B: Browser, C: Browser, D: Browser, V: Browser;
let adultChat = '';
let teenChat = '';

beforeAll(async () => {
  await migrate(() => {});
  // Fresh rate-limit counters so repeated runs don't trip the signup limit.
  const rl = await redis.keys('rl:*');
  if (rl.length) await redis.del(...rl);
  server = http.createServer(createApp());
  createIo(server);
  await new Promise<void>((r) => server.listen(0, r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}, 30_000);

afterAll(async () => {
  for (const s of sockets) s.disconnect();
  server?.close();
  await pool.end();
  redis.disconnect();
});

describe('anonymous identities (no accounts)', () => {
  it('starts two adults and two under-18s with generated identities', async () => {
    A = await signup('adultA', 'adult', [], ['breakups']);
    B = await signup('adultB', 'adult', ['breakups'], []);
    C = await signup('teenC', 'under18', ['exams'], ['family']);
    D = await signup('teenD', 'under18', ['family'], ['exams']);
    const me = await A.api('GET', '/me');
    expect(me.data.profile.handle).toMatch(/^[A-Z][a-z]+[A-Z][a-z]+\d{4}$/);
    expect(me.data.account.ageBracket).toBe('adult');
    expect(me.data.account.hasAccessKey).toBe(false);
  });

  it('refuses to start without accepting the terms', async () => {
    const res = await new Browser('x').api('POST', '/auth/start', { ageBracket: 'adult', acceptTerms: false });
    expect(res.status).toBe(400);
  });

  it('does not let a user change their own age bracket, even in SQL', async () => {
    await expect(query(`UPDATE users SET age_bracket = 'adult' WHERE id = $1`, [await userId(C)])).rejects.toThrow(/admin/);
  });
});

describe('matching with separate age pools', () => {
  it('never pairs an adult with an under-18 user', async () => {
    const found: string[] = [];
    A.socket.once('match:found', () => found.push('A'));
    C.socket.once('match:found', () => found.push('C'));
    expect((await A.join('random')).ok).toBe(true);
    expect((await C.join('random')).ok).toBe(true);
    await sleep(1500);
    expect(found).toEqual([]);
  });

  it('pairs adults with adults and teens with teens', async () => {
    const aMatch = A.next('match:found');
    const bMatch = B.next('match:found');
    await B.join('random');
    adultChat = (await aMatch).chatId;
    expect((await bMatch).chatId).toBe(adultChat);

    const cMatch = C.next('match:found');
    await D.join('random');
    teenChat = (await cMatch).chatId;
    expect(teenChat).not.toBe(adultChat);
  });

  it('refuses a mixed chat at the database level', async () => {
    const ids = { rows: [{ id: await userId(A) }, { id: await userId(D) }] };
    const chat = await one<{ id: string }>(
      `INSERT INTO chats (mode, involves_minor, expires_at) VALUES ('random', true, now() + interval '1 hour') RETURNING id`,
    );
    await expect(
      query(`INSERT INTO chat_participants (chat_id, user_id) VALUES ($1, $2), ($1, $3)`, [chat!.id, ids.rows[0].id, ids.rows[1].id]),
    ).rejects.toThrow(/age pool violation/);
    await query(`DELETE FROM chats WHERE id = $1`, [chat!.id]);
  });
});

describe('chat and the private-information filter', () => {
  it('delivers ordinary messages to the other person', async () => {
    const received = B.next('chat:message');
    const res = await A.send(adultChat, 'Hi, rough week. Can I vent for a bit?');
    expect(res.ok).toBe(true);
    expect((await received).message).toMatchObject({ mine: false, text: 'Hi, rough week. Can I vent for a bit?' });
  });

  it('blocks phone numbers, including spelled-out ones', async () => {
    const r1 = await A.send(adultChat, 'text me on 0888 123 456');
    expect(r1).toMatchObject({ ok: false });
    const r2 = await A.send(adultChat, 'нула осем осем осем едно две три четири пет шест');
    expect(r2).toMatchObject({ ok: false, error: 'pii_blocked' });
  });

  it('escalates repeated attempts to a stronger warning', async () => {
    const r = await A.send(adultChat, 'ivan at gmail dot com');
    expect(r).toMatchObject({ ok: false, error: 'pii_blocked', strikeLevel: 'strong' });
  });

  it('asks before sending a name, then sends when confirmed', async () => {
    const r1 = await A.send(adultChat, 'my name is Ana by the way');
    expect(r1).toMatchObject({ ok: false, error: 'needs_confirm', warnings: ['share_name'] });
    const r2 = await A.send(adultChat, 'my name is Ana by the way', true);
    expect(r2.ok).toBe(true);
  });

  it('shows the crisis banner to both people', async () => {
    const self = B.next('chat:safety');
    const partner = A.next('chat:safety');
    const r = await B.send(adultChat, "honestly I don't want to live anymore");
    expect(r.ok).toBe(true);
    expect(await self).toMatchObject({ kind: 'crisis', audience: 'self' });
    expect(await partner).toMatchObject({ kind: 'crisis', audience: 'partner' });
    const state = await A.api('GET', `/chats/${adultChat}`);
    expect(state.data.crisisRole).toBe('partner');
  });
});

describe('grooming-pattern detection (strict mode for under-18 chats)', () => {
  it('blocks and flags secrecy requests in a chat with a minor', async () => {
    const r = await C.send(teenChat, "don't tell your parents about this");
    expect(r).toMatchObject({ ok: false, error: 'secrecy_blocked' });
  });

  it('delivers a personal question but reminds the recipient and flags the chat', async () => {
    const reminder = C.next('chat:safety');
    const r = await D.send(teenChat, 'на колко си години?');
    expect(r.ok).toBe(true);
    expect(await reminder).toMatchObject({ kind: 'personal_question', audience: 'partner' });
    const c = await one<{ reasons: string[]; involves_minor: boolean; priority: number }>(
      `SELECT reasons, involves_minor, priority FROM moderation_cases WHERE chat_id = $1 AND status = 'open'`,
      [teenChat],
    );
    expect(c?.involves_minor).toBe(true);
    expect(c?.reasons).toEqual(expect.arrayContaining(['auto.secrecy', 'auto.personalQuestions']));
    expect(c!.priority).toBeGreaterThanOrEqual(1000);
    const snap = await one(`SELECT 1 FROM moderation_snapshots s JOIN moderation_cases c ON c.id = s.case_id WHERE c.chat_id = $1`, [teenChat]);
    expect(snap).not.toBeNull();
  });
});

describe('leaving, rating and Trained Volunteers', () => {
  it('ends the chat for both when one person leaves, then allows rating', async () => {
    const ended = D.next('chat:ended');
    expect((await C.api('POST', `/chats/${teenChat}/leave`)).status).toBe(200);
    expect(await ended).toMatchObject({ reason: 'left', byMe: false });
    const rate = await D.api('POST', `/chats/${teenChat}/rate`, { score: 5, helped: true });
    expect(rate.status).toBe(200);
    const cMe = await C.api('GET', '/me');
    expect(cMe.data.profile.helpedCount).toBe(1);
    expect(cMe.data.profile.ratingAverage).toBe(5);
  });

  it('matches an under-18 user with an available Trained Volunteer', async () => {
    // A volunteer created directly (the course + admin approval are tested below).
    const volunteerKey = recoveryCode();
    const user = await one<{ id: string }>(
      `INSERT INTO users (age_bracket, access_key_hash) VALUES ('adult', $1) RETURNING id`,
      [accessKeyHash(volunteerKey)],
    );
    await query(
      `INSERT INTO profiles (user_id, handle, avatar_color, avatar_shape, can_help, setup_done) VALUES ($1, $2, '#5B8C85', 'leaf', '{family}', true)`,
      [user!.id, `Vol${run}`.slice(0, 20)],
    );
    await query(`INSERT INTO volunteers (user_id, status, probation_remaining, daily_cap_minutes) VALUES ($1, 'probation', 2, 60)`, [user!.id]);
    V = new Browser('volunteer');
    expect((await V.api('POST', '/auth/restore', { accessKey: volunteerKey.toLowerCase() })).status).toBe(200);
    await V.connect();
    const avail = await new Promise<any>((r) => V.socket.emit('volunteer:availability', { available: true }, r));
    expect(avail).toMatchObject({ ok: true, state: { available: true, status: 'probation' } });

    // Volunteers on probation are kept away from minors by default…
    let matchedEarly = false;
    C.socket.once('match:found', () => (matchedEarly = true));
    const teenWaiting = await C.join('volunteer');
    expect(teenWaiting.ok).toBe(true);
    await sleep(1200);
    await runMatcher();
    expect(matchedEarly).toBe(false);
    C.socket.removeAllListeners('match:found');
    // …so promote to active and the minor is matched.
    await query(`UPDATE volunteers SET status = 'active' WHERE user_id = $1`, [user!.id]);
    const cMatch = C.next('match:found', 6000);
    const vMatch = V.next('match:found', 6000);
    await runMatcher();
    const { chatId } = await cMatch;
    expect((await vMatch).chatId).toBe(chatId);
    const state = await C.api('GET', `/chats/${chatId}`);
    expect(state.data.partner.isTrainedVolunteer).toBe(true);
    expect(state.data.partnerIsVolunteer).toBe(true);
    expect(JSON.stringify(state.data)).not.toMatch(/ageBracket|under18|adult/);
    await V.api('POST', `/chats/${chatId}/leave`);
  }, 20_000);

  it('runs the course: modules, quiz, then awaiting admin review', async () => {
    // A badge must survive a cleared browser: no access key, no application.
    expect((await B.api('POST', '/volunteer/apply')).data.error).toBe('access_key_required');
    const key = await B.api('POST', '/me/access-key');
    expect(key.data.accessKey).toMatch(/^[A-Z2-9]{4}(-[A-Z2-9]{4}){3}$/);
    expect((await B.api('POST', '/volunteer/apply')).status).toBe(201);
    const early = await B.api('POST', '/volunteer/quiz', { answers: Array(10).fill(0) });
    expect(early.data.error).toBe('training_incomplete');
    for (const m of ['listening', 'boundaries', 'crisis', 'privacy', 'platform']) {
      expect((await B.api('POST', `/volunteer/modules/${m}/complete`)).status).toBe(200);
    }
    const quiz = await B.api('POST', '/volunteer/quiz', { answers: [1, 2, 0, 3, 1, 2, 0, 2, 3, 1] });
    expect(quiz.data).toMatchObject({ score: 100, passed: true });
    expect(quiz.data.application.status).toBe('awaiting_review');
    expect(quiz.data.application.reference).toMatch(/^[0-9A-F]{8}$/);
    // Under-18s can't apply.
    expect((await D.api('POST', '/volunteer/apply')).data.error).toBe('adult_only');
  });
});

describe('moderation, admin 2FA and the audit log', () => {
  const secret = generateTotpSecret();
  const admin = new Browser('admin');

  it('requires a valid one-time code and rejects reuse', async () => {
    await createAdmin(`mod_${run}`, 'admin', 'admin-password-123', secret);
    const bad = await admin.api('POST', '/admin/login', { username: `mod_${run}`, password: 'admin-password-123', code: '000000' });
    expect(bad.status).toBe(401);
    const code = totp(secret);
    const ok = await admin.api('POST', '/admin/login', { username: `mod_${run}`, password: 'admin-password-123', code });
    expect(ok.status).toBe(200);
    const replay = await new Browser('x').api('POST', '/admin/login', { username: `mod_${run}`, password: 'admin-password-123', code });
    expect(replay.status).toBe(401);
  });

  it('keeps user sessions out of the admin API', async () => {
    expect((await A.api('GET', '/admin/cases')).status).toBe(401);
  });

  it('lists cases involving minors first and logs opening a chat', async () => {
    const queue = await admin.api('GET', '/admin/cases?status=open');
    expect(queue.status).toBe(200);
    const priorities = queue.data.cases.map((c: any) => c.priority);
    expect([...priorities].sort((x: number, y: number) => y - x)).toEqual(priorities);
    const row = await one<{ id: string }>(`SELECT id FROM moderation_cases WHERE chat_id = $1 AND kind = 'chat'`, [teenChat]);
    const teenCase = queue.data.cases.find((c: any) => c.id === row!.id);
    expect(teenCase).toMatchObject({ involvesMinor: true });

    const content = await admin.api('POST', `/admin/cases/${teenCase.id}/open`);
    expect(content.data.evidence.map((e: any) => e.text)).toContain("don't tell your parents about this");
    expect(content.data.transcript.map((m: any) => m.text)).toContain('на колко си години?');

    const log = await admin.api('GET', '/admin/audit');
    expect(log.data.entries.some((e: any) => e.action === 'case.open_chat' && e.targetId === teenCase.id)).toBe(true);
    await expect(query(`DELETE FROM admin_audit_log`)).rejects.toThrow(/append-only/);
  });

  it('approves a volunteer with an encrypted identity record', async () => {
    const apps = await admin.api('GET', '/admin/applications?status=awaiting_review');
    const handle = (await B.api('GET', '/me')).data.profile.handle;
    const app = apps.data.applications.find((a: any) => a.handle === handle);
    expect(app).toBeTruthy();
    const res = await admin.api('POST', `/admin/applications/${app.id}/approve`, {
      legalName: 'Test Person',
      verificationMethod: 'video_call',
    });
    expect(res.status).toBe(200);
    const raw = await one<{ identity_enc: string }>(`SELECT identity_enc FROM restricted.volunteer_identities ORDER BY verified_at DESC LIMIT 1`);
    expect(raw!.identity_enc).not.toContain('Test Person');
    const identity = await admin.api('GET', `/admin/users/${app.userId}/identity`);
    expect(identity.data.legalName).toBe('Test Person');
    const bMe = await B.api('GET', '/me');
    expect(bMe.data.profile.isTrainedVolunteer).toBe(true);
    expect(bMe.data.volunteer.status).toBe('probation');
  });
});

describe('auto-deletion with the snapshot-on-report exception', () => {
  it('keeps a copy of a reported chat after the chat itself is deleted', async () => {
    const report = await A.api('POST', `/chats/${adultChat}/report`, { reason: 'other', note: 'testing the report flow' });
    expect(report.status).toBe(200);
    await query(`UPDATE chats SET expires_at = now() - interval '1 second' WHERE id = $1`, [adultChat]);
    const deleted = A.next('chat:deleted');
    await sweep();
    expect((await deleted).chatId).toBe(adultChat);
    expect(await one(`SELECT 1 FROM chats WHERE id = $1`, [adultChat])).toBeNull();
    expect(await one(`SELECT 1 FROM messages WHERE chat_id = $1`, [adultChat])).toBeNull();
    const snap = await one<{ transcript_enc: string }>(
      `SELECT s.transcript_enc FROM moderation_snapshots s JOIN moderation_cases c ON c.id = s.case_id WHERE c.chat_id = $1`,
      [adultChat],
    );
    expect(snap).not.toBeNull();
    expect(snap!.transcript_enc).not.toContain('vent');
    expect((await A.api('GET', `/chats/${adultChat}`)).status).toBe(404);
  });

  it('warns 30 minutes before deletion and deletes on read once expired', async () => {
    const aMatch = A.next('match:found');
    await A.join('random');
    const E = await signup('adultE', 'adult');
    await E.join('random');
    const { chatId } = await aMatch;
    await query(`UPDATE chats SET expires_at = now() + interval '10 minutes' WHERE id = $1`, [chatId]);
    const warning = A.next('chat:expiry_warning');
    await sweep();
    expect((await warning).chatId).toBe(chatId);
    // A new message resets the timer.
    const reset = A.next('chat:expiry_reset');
    await E.send(chatId, 'still here');
    expect((await reset).chatId).toBe(chatId);
    // Expired + read → deleted immediately, without waiting for the job.
    await query(`UPDATE chats SET expires_at = now() - interval '1 second' WHERE id = $1`, [chatId]);
    expect((await A.api('GET', `/chats/${chatId}`)).status).toBe(404);
    expect(await one(`SELECT 1 FROM chats WHERE id = $1`, [chatId])).toBeNull();
  }, 15_000);
});

describe('access keys and forgetting', () => {
  it('restores the same identity on another device with the access key', async () => {
    const key = (await A.api('POST', '/me/access-key')).data.accessKey as string;
    const handle = (await A.api('GET', '/me')).data.profile.handle;
    const phone = new Browser('phone');
    expect((await phone.api('POST', '/auth/restore', { accessKey: key.replace(/-/g, ' ') })).status).toBe(200);
    expect((await phone.api('GET', '/me')).data.profile.handle).toBe(handle);
    expect((await new Browser('guess').api('POST', '/auth/restore', { accessKey: 'AAAA-BBBB-CCCC-DDDD' })).status).toBe(401);
    // A new key replaces the old one.
    await A.api('POST', '/me/access-key');
    expect((await new Browser('old').api('POST', '/auth/restore', { accessKey: key })).status).toBe(401);
  });

  it('forgets an identity completely', async () => {
    const F = await signup('forgetF', 'adult');
    const id = await userId(F);
    expect((await F.api('POST', '/me/delete')).status).toBe(200);
    expect(await one(`SELECT 1 FROM users WHERE id = $1`, [id])).toBeNull();
    expect((await F.api('GET', '/me')).status).toBe(401);
  });
});
