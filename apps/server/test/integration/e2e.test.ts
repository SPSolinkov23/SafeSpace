/**
 * End-to-end test against real PostgreSQL + Redis (docker compose up -d postgres redis):
 *
 *   npm run test:integration -w @safespace/server
 *
 * Boots the API + Socket.IO in-process on a random port and drives it like
 * browsers would. Every identity is new, so it can run against a dev database.
 */
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { io as connect, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, MatchMode, SendResult, ServerToClientEvents } from '@safespace/shared';
import { createApp } from '../../src/app';
import { createIo } from '../../src/realtime/io';
import { migrate } from '../../src/migrate';
import { pool, query, one } from '../../src/db';
import { redis } from '../../src/redis';
import { sweep } from '../../src/jobs/scheduler';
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
      if (pair.startsWith('ss_session=') || pair.startsWith('ss_admin=')) this.cookie = pair;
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

  join(mode: MatchMode | string) {
    return new Promise<any>((resolve) => this.socket.emit('queue:join', { mode: mode as MatchMode }, resolve));
  }

  leave() {
    return new Promise<void>((resolve) => this.socket.emit('queue:leave', () => resolve()));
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

/** "Start talking": no account and no age group, straight to choosing a mode. */
async function start(name: string, canHelp: string[] = [], needsHelp: string[] = []) {
  const b = new Browser(name);
  const res = await b.api('POST', '/auth/start', { acceptTerms: true });
  expect(res.status, JSON.stringify(res.data)).toBe(201);
  if (canHelp.length || needsHelp.length) {
    expect((await b.api('PUT', '/me/profile', { canHelp, needsHelp, style: 'listen' })).status).toBe(200);
  }
  await b.connect();
  return b;
}

/** Both browsers wait for match:found; returns the shared chat id. */
async function expectMatch(a: Browser, b: Browser, joinA: () => Promise<unknown>, joinB: () => Promise<unknown>) {
  const aMatch = a.next('match:found', 5000);
  const bMatch = b.next('match:found', 5000);
  await joinA();
  await joinB();
  const { chatId } = await aMatch;
  expect((await bMatch).chatId).toBe(chatId);
  return chatId;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

let T: Browser, L: Browser, M1: Browser, M2: Browser;
let supportChat = '';
let mutualChat = '';

beforeAll(async () => {
  await migrate(() => {});
  // Fresh rate-limit counters and queues so repeated runs start clean.
  const stale = [...(await redis.keys('rl:*')), ...(await redis.keys('mq:*'))];
  if (stale.length) await redis.del(...stale);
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

describe('starting without an account or an age group', () => {
  it('creates an anonymous identity from the terms alone', async () => {
    T = await start('talker', [], ['breakups']);
    L = await start('listener', ['breakups'], []);
    M1 = await start('mutual1');
    M2 = await start('mutual2');
    const me = await T.api('GET', '/me');
    expect(me.data.profile.handle).toMatch(/^[A-Z][a-z]+[A-Z][a-z]+\d{4}$/);
    expect(me.data.account).not.toHaveProperty('ageBracket');
    expect(me.data.account.hasAccessKey).toBe(false);
  });

  it('refuses to start without accepting the terms', async () => {
    expect((await new Browser('x').api('POST', '/auth/start', { acceptTerms: false })).status).toBe(400);
  });

  it('has no age column left in the database', async () => {
    const col = await one(`SELECT 1 FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'age_bracket'`);
    expect(col).toBeNull();
  });
});

describe('flow 1 + 2: "I need to be heard" ↔ "I want to listen to someone"', () => {
  it('does not match two people who both want to be heard', async () => {
    const extra = await start('talker2');
    let matched = false;
    T.socket.once('match:found', () => (matched = true));
    extra.socket.once('match:found', () => (matched = true));
    expect((await T.join('talk')).ok).toBe(true);
    const joined = await extra.join('talk');
    expect(joined.status.partnersWaiting).toBe(0);
    await sleep(800);
    expect(matched).toBe(false);
    await T.leave();
    await extra.leave();
    T.socket.removeAllListeners('match:found');
    extra.socket.disconnect();
  });

  it('shows the waiting screen state, and cancelling leaves the queue', async () => {
    const joined = await T.join('talk');
    expect(joined).toMatchObject({ ok: true, status: { mode: 'talk' } });
    const left = T.next('queue:left');
    await T.leave();
    await left;
    expect(await redis.zscore('mq:talk', await userId(T))).toBeNull();
  });

  it('matches a talker with a listener, exactly two people', async () => {
    supportChat = await expectMatch(T, L, () => T.join('talk'), () => L.join('listen'));
    const parts = await query(`SELECT role FROM chat_participants WHERE chat_id = $1 ORDER BY role`, [supportChat]);
    expect(parts.rows.map((r) => r.role)).toEqual(['talker', 'listener']);
  });

  it('tells each person who shares and who listens', async () => {
    const t = (await T.api('GET', `/chats/${supportChat}`)).data;
    const l = (await L.api('GET', `/chats/${supportChat}`)).data;
    expect(t).toMatchObject({ kind: 'support', myRole: 'talker', partnerRole: 'listener', status: 'active' });
    expect(l).toMatchObject({ kind: 'support', myRole: 'listener', partnerRole: 'talker' });
  });

  it('refuses to be in two queues or two chats at once', async () => {
    expect(await L.join('mutual')).toMatchObject({ ok: false, error: 'already_in_chat', chatId: supportChat });
    expect(await L.join('nonsense')).toMatchObject({ ok: false, error: 'invalid_mode' });
  });
});

describe('flow 3: "Free conversation" ↔ "Free conversation"', () => {
  it('does not match free conversation with someone who wants to be heard', async () => {
    const talker = await start('talker3');
    let matched = false;
    M1.socket.once('match:found', () => (matched = true));
    await M1.join('mutual');
    await talker.join('talk');
    await sleep(800);
    expect(matched).toBe(false);
    await M1.leave();
    await talker.leave();
    M1.socket.removeAllListeners('match:found');
    talker.socket.disconnect();
  });

  it('matches two people who chose free conversation', async () => {
    mutualChat = await expectMatch(M1, M2, () => M1.join('mutual'), () => M2.join('mutual'));
    const state = (await M1.api('GET', `/chats/${mutualChat}`)).data;
    expect(state).toMatchObject({ kind: 'mutual', myRole: 'mutual', partnerRole: 'mutual' });
  });
});

describe('strictly one-on-one, enforced by the database', () => {
  it('refuses a third participant', async () => {
    const third = await start('third');
    await expect(
      query(`INSERT INTO chat_participants (chat_id, user_id, role) VALUES ($1, $2, 'mutual')`, [mutualChat, await userId(third)]),
    ).rejects.toThrow(/one-on-one/);
  });

  it('refuses a support chat with two talkers', async () => {
    const chat = await one<{ id: string }>(`INSERT INTO chats (kind, expires_at) VALUES ('support', now() + interval '1 hour') RETURNING id`);
    const a = await start('x1');
    const b = await start('x2');
    await expect(
      query(`INSERT INTO chat_participants (chat_id, user_id, role) VALUES ($1, $2, 'talker'), ($1, $3, 'talker')`, [chat!.id, await userId(a), await userId(b)]),
    ).rejects.toThrow(/one talker and one listener/);
    await query(`DELETE FROM chats WHERE id = $1`, [chat!.id]);
  });
});

describe('chat and the safety filters', () => {
  it('delivers messages and the typing indicator to the other person', async () => {
    const typing = L.next('chat:typing');
    T.socket.emit('chat:typing', { chatId: supportChat });
    expect((await typing).chatId).toBe(supportChat);
    const received = L.next('chat:message');
    expect((await T.send(supportChat, 'Hi, rough week. Can I vent for a bit?')).ok).toBe(true);
    expect((await received).message).toMatchObject({ mine: false, text: 'Hi, rough week. Can I vent for a bit?' });
  });

  it('blocks phone numbers and escalates repeated attempts', async () => {
    expect(await T.send(supportChat, 'text me on 0888 123 456')).toMatchObject({ ok: false });
    expect(await T.send(supportChat, 'нула осем осем осем едно две три четири пет шест')).toMatchObject({ ok: false, error: 'pii_blocked' });
    expect(await T.send(supportChat, 'ivan at gmail dot com')).toMatchObject({ ok: false, error: 'pii_blocked', strikeLevel: 'strong' });
  });

  it('asks before sending a name, then sends when confirmed', async () => {
    expect(await T.send(supportChat, 'my name is Ana by the way')).toMatchObject({ ok: false, error: 'needs_confirm', warnings: ['share_name'] });
    expect((await T.send(supportChat, 'my name is Ana by the way', true)).ok).toBe(true);
  });

  it('shows the crisis banner to both people', async () => {
    const self = T.next('chat:safety');
    const partner = L.next('chat:safety');
    expect((await T.send(supportChat, "honestly I don't want to live anymore")).ok).toBe(true);
    expect(await self).toMatchObject({ kind: 'crisis', audience: 'self' });
    expect(await partner).toMatchObject({ kind: 'crisis', audience: 'partner' });
  });

  it('applies the strict rules to everyone (ages are unknown)', async () => {
    expect(await M1.send(mutualChat, "don't tell your parents about this")).toMatchObject({ ok: false, error: 'secrecy_blocked' });
    const reminder = M1.next('chat:safety');
    expect((await M2.send(mutualChat, 'на колко си години?')).ok).toBe(true);
    expect(await reminder).toMatchObject({ kind: 'personal_question', audience: 'partner' });
    const c = await one<{ reasons: string[] }>(`SELECT reasons FROM moderation_cases WHERE chat_id = $1 AND status = 'open'`, [mutualChat]);
    expect(c?.reasons).toEqual(expect.arrayContaining(['auto.secrecy', 'auto.personalQuestions']));
  });
});

describe('ending a conversation', () => {
  it('notifies the other person when someone leaves, and both can start again', async () => {
    const ended = M2.next('chat:ended');
    expect((await M1.api('POST', `/chats/${mutualChat}/leave`)).status).toBe(200);
    expect(await ended).toMatchObject({ reason: 'left', byMe: false });
    const state = (await M2.api('GET', `/chats/${mutualChat}`)).data;
    expect(state).toMatchObject({ status: 'ended', partnerLeft: true, canRate: true });
    expect((await M2.api('POST', `/chats/${mutualChat}/rate`, { score: 5, helped: true })).status).toBe(200);
    // Free to start a new conversation straight away.
    expect((await M2.join('mutual')).ok).toBe(true);
    await M2.leave();
  });
});

describe('Trained Volunteers listen', () => {
  it('a certified volunteer who chooses "listen" is marked as the chat’s volunteer', async () => {
    const key = recoveryCode();
    const user = await one<{ id: string }>(`INSERT INTO users (access_key_hash) VALUES ($1) RETURNING id`, [accessKeyHash(key)]);
    await query(
      `INSERT INTO profiles (user_id, handle, avatar_color, avatar_shape, can_help, setup_done) VALUES ($1, $2, '#5B8C85', 'leaf', '{family}', true)`,
      [user!.id, `Vol${run}`.slice(0, 20)],
    );
    await query(`INSERT INTO volunteers (user_id, status, probation_remaining) VALUES ($1, 'probation', 2)`, [user!.id]);
    const V = new Browser('volunteer');
    expect((await V.api('POST', '/auth/restore', { accessKey: key.toLowerCase() })).status).toBe(200);
    await V.connect();
    const seeker = await start('seeker');

    const chatId = await expectMatch(V, seeker, () => V.join('listen'), () => seeker.join('talk'));
    const state = (await seeker.api('GET', `/chats/${chatId}`)).data;
    expect(state.partner.isTrainedVolunteer).toBe(true);
    expect(state).toMatchObject({ partnerIsVolunteer: true, mayBeReviewed: true, myRole: 'talker', partnerRole: 'listener' });

    // Probation: a finished chat with messages becomes a review case.
    expect((await seeker.send(chatId, 'thanks for listening')).ok).toBe(true);
    await V.api('POST', `/chats/${chatId}/leave`);
    const review = await one(`SELECT 1 FROM moderation_cases WHERE chat_id = $1 AND kind = 'probation'`, [chatId]);
    expect(review).not.toBeNull();
  }, 15_000);

  it('runs the course: access key, modules, quiz, then awaiting admin review', async () => {
    expect((await L.api('POST', '/volunteer/apply')).data.error).toBe('access_key_required');
    expect((await L.api('POST', '/me/access-key')).data.accessKey).toMatch(/^[A-Z2-9]{4}(-[A-Z2-9]{4}){3}$/);
    expect((await L.api('POST', '/volunteer/apply')).status).toBe(201);
    expect((await L.api('POST', '/volunteer/quiz', { answers: Array(10).fill(0) })).data.error).toBe('training_incomplete');
    for (const m of ['listening', 'boundaries', 'crisis', 'privacy', 'platform']) {
      expect((await L.api('POST', `/volunteer/modules/${m}/complete`)).status).toBe(200);
    }
    const quiz = await L.api('POST', '/volunteer/quiz', { answers: [1, 2, 0, 3, 1, 2, 0, 2, 3, 1] });
    expect(quiz.data).toMatchObject({ score: 100, passed: true });
    expect(quiz.data.application.status).toBe('awaiting_review');
  });
});

describe('moderation, admin 2FA and the audit log', () => {
  const secret = generateTotpSecret();
  const admin = new Browser('admin');

  it('requires a valid one-time code and rejects reuse', async () => {
    await createAdmin(`mod_${run}`, 'admin', 'admin-password-123', secret);
    expect((await admin.api('POST', '/admin/login', { username: `mod_${run}`, password: 'admin-password-123', code: '000000' })).status).toBe(401);
    const code = totp(secret);
    expect((await admin.api('POST', '/admin/login', { username: `mod_${run}`, password: 'admin-password-123', code })).status).toBe(200);
    expect((await new Browser('x').api('POST', '/admin/login', { username: `mod_${run}`, password: 'admin-password-123', code })).status).toBe(401);
  });

  it('keeps user sessions out of the admin API', async () => {
    expect((await T.api('GET', '/admin/cases')).status).toBe(401);
  });

  it('sorts the queue by priority and logs opening a chat', async () => {
    const queue = await admin.api('GET', '/admin/cases?status=open');
    const priorities = queue.data.cases.map((c: any) => c.priority);
    expect([...priorities].sort((x: number, y: number) => y - x)).toEqual(priorities);
    const row = await one<{ id: string }>(`SELECT id FROM moderation_cases WHERE chat_id = $1 AND kind = 'chat'`, [mutualChat]);
    const content = await admin.api('POST', `/admin/cases/${row!.id}/open`);
    expect(content.data.evidence.map((e: any) => e.text)).toContain("don't tell your parents about this");
    expect(content.data.transcript.map((m: any) => m.text)).toContain('на колко си години?');
    const log = await admin.api('GET', '/admin/audit');
    expect(log.data.entries.some((e: any) => e.action === 'case.open_chat' && e.targetId === row!.id)).toBe(true);
    await expect(query(`DELETE FROM admin_audit_log`)).rejects.toThrow(/append-only/);
    expect((await admin.api('GET', '/admin/summary')).data).not.toHaveProperty('minors');
  });

  it('approves a volunteer with an encrypted identity record', async () => {
    const apps = await admin.api('GET', '/admin/applications?status=awaiting_review');
    const handle = (await L.api('GET', '/me')).data.profile.handle;
    const app = apps.data.applications.find((a: any) => a.handle === handle);
    expect((await admin.api('POST', `/admin/applications/${app.id}/approve`, { legalName: 'Test Person', verificationMethod: 'video_call' })).status).toBe(200);
    const raw = await one<{ identity_enc: string }>(`SELECT identity_enc FROM restricted.volunteer_identities ORDER BY verified_at DESC LIMIT 1`);
    expect(raw!.identity_enc).not.toContain('Test Person');
    expect((await admin.api('GET', `/admin/users/${app.userId}/identity`)).data.legalName).toBe('Test Person');
    expect((await L.api('GET', '/me')).data.profile.isTrainedVolunteer).toBe(true);
  });

  it('strikes: a wait and a new quiz, then a wait and a harder quiz, then out for good', async () => {
    const id = await userId(L);
    const revoke = async () => expect((await admin.api('POST', `/admin/users/${id}/actions`, { action: 'volunteer_revoke' })).status).toBe(200);
    const volunteer = async () => (await L.api('GET', '/me')).data.volunteer;
    const backdate = (days: number) => query(`UPDATE volunteers SET last_strike_at = now() - ($2 || ' days')::interval WHERE user_id = $1`, [id, days]);
    // Some ratings as a volunteer, to check they are cleared on return.
    await query(`UPDATE volunteers SET rating_sum = 9, rating_count = 5 WHERE user_id = $1`, [id]);

    // Strike 1: a 7-day wait, then a different quiz (the course counts as read) that gives the badge back.
    await revoke();
    expect(await volunteer()).toMatchObject({ status: 'revoked', strikes: 1, banned: false, retakeQuiz: 'retake' });
    expect((await volunteer()).reapplyAt).not.toBeNull();
    expect((await L.api('POST', '/volunteer/apply')).data.error).toBe('volunteer_strike_wait');
    await backdate(8);
    expect((await volunteer()).reapplyAt).toBeNull();
    const retake = await L.api('POST', '/volunteer/apply');
    expect(retake.status).toBe(201);
    expect(retake.data.application).toMatchObject({ quiz: 'retake', status: 'training' });
    expect(retake.data.application.modulesCompleted).toHaveLength(5);
    expect((await L.api('POST', '/volunteer/quiz', { answers: Array(12).fill(0) })).data.error).toBe('validation');
    const passed = await L.api('POST', '/volunteer/quiz', { answers: [1, 2, 1, 3, 3, 0, 0, 2, 2, 3] });
    expect(passed.data).toMatchObject({ score: 100, passed: true, reinstated: true });
    expect(await volunteer()).toMatchObject({ status: 'probation', strikes: 1, ratingCount: 0 });
    expect((await L.api('GET', '/me')).data.profile.isTrainedVolunteer).toBe(true);

    // Strike 2: a 30-day wait, then a harder quiz with a higher pass mark (11 of 12 needed).
    await revoke();
    expect(await volunteer()).toMatchObject({ strikes: 2, retakeQuiz: 'hard' });
    await backdate(29);
    expect((await L.api('POST', '/volunteer/apply')).data.error).toBe('volunteer_strike_wait');
    await backdate(31);
    expect((await L.api('POST', '/volunteer/apply')).data.application.quiz).toBe('hard');
    const HARD = [1, 2, 1, 0, 2, 2, 3, 0, 0, 3, 1, 2];
    const twoWrong = [...HARD.slice(0, 10), 0, 0];
    expect((await L.api('POST', '/volunteer/quiz', { answers: twoWrong })).data).toMatchObject({ score: 83, passed: false, passPercent: 90 });
    await query(`UPDATE volunteer_applications SET last_attempt_at = now() - interval '2 hours' WHERE user_id = $1 AND status = 'training'`, [id]);
    expect((await L.api('POST', '/volunteer/quiz', { answers: HARD })).data).toMatchObject({ passed: true, reinstated: true });
    expect((await volunteer()).status).toBe('probation');

    // Strike 3: out of the volunteer programme for good.
    await revoke();
    expect(await volunteer()).toMatchObject({ status: 'revoked', strikes: 3, banned: true, reapplyAt: null, retakeQuiz: null });
    await backdate(3650);
    expect((await L.api('POST', '/volunteer/apply')).data.error).toBe('volunteer_banned');
    const notices = (await L.api('GET', '/me')).data.notices.map((n: any) => n.kind);
    expect(notices).toEqual(expect.arrayContaining(['volunteer_strike', 'volunteer_reinstated', 'volunteer_banned']));
  });

  /** Every test identity comes from 127.0.0.1, so each IP-ban test lifts its ban again at the end. */
  const waitForBan = async (id: string) => {
    for (let i = 0; i < 40; i++) {
      if ((await one<{ status: string }>(`SELECT status FROM users WHERE id = $1`, [id]))?.status === 'banned') return;
      await new Promise((r) => setTimeout(r, 50));
    }
    throw new Error('not banned');
  };
  const expectIpBanned = async (bystander: Browser) => {
    expect((await new Browser('new identity').api('POST', '/auth/start', { acceptTerms: true })).data.error).toBe('ip_banned');
    expect((await bystander.api('GET', '/me')).data.error).toBe('ip_banned');
    await expect(new Browser('socket').connect()).rejects.toThrow('ip_banned');
  };
  // If a test fails half-way, don't leave 127.0.0.1 banned for every test after it.
  const cleanUpIpBans = async () => {
    const rows = (await query<{ ip_hash: Buffer }>(`DELETE FROM ip_bans RETURNING ip_hash`)).rows;
    if (rows.length) await redis.del(...rows.map((r) => `ipban:${r.ip_hash.toString('base64url')}`));
  };
  afterEach(cleanUpIpBans);
  const liftAndCheck = async (id: string) => {
    expect((await admin.api('POST', `/admin/users/${id}/actions`, { action: 'unban' })).status).toBe(200);
    expect((await admin.api('GET', `/admin/users/${id}`)).data.ipBans).toBe(0);
    expect((await new Browser('after lift').api('POST', '/auth/start', { acceptTerms: true })).status).toBe(201);
  };

  it('banned words: blocked, then reviewed, then the account is banned with its IP until a moderator lifts it', async () => {
    const abuser = await start('abuser');
    const bystander = await start('bystander'); // a different identity on the same connection
    const id = await userId(abuser);
    const chatId = await expectMatch(abuser, bystander, () => abuser.join('mutual'), () => bystander.join('mutual'));

    expect(await abuser.send(chatId, 'fuck you')).toMatchObject({ ok: false, error: 'abuse_blocked', strikeLevel: 'normal' });
    // An ordinary message still gets through.
    expect((await abuser.send(chatId, 'this week was awful')).ok).toBe(true);
    // Blocked messages 2 to 8; from the 3rd the account is in the moderation queue.
    for (let i = 2; i <= 8; i++) expect(await abuser.send(chatId, 'kys')).toMatchObject({ ok: false, error: 'abuse_blocked' });
    const review = await one(`SELECT 1 FROM moderation_cases WHERE subject_user_id = $1 AND 'auto.abuseRepeated' = ANY(reasons)`, [id]);
    expect(review).not.toBeNull();
    // The 9th: the last warning.
    expect(await abuser.send(chatId, 'kys')).toMatchObject({ error: 'abuse_blocked', strikeLevel: 'strong' });

    // The 10th: the sender is told, then banned together with the IP.
    expect(await abuser.send(chatId, 'еба ти майката')).toMatchObject({ error: 'abuse_blocked', strikeLevel: 'flagged' });
    await waitForBan(id);
    await expectIpBanned(bystander);

    // The admin area still works from the same IP; only keyed hashes are stored.
    const summary = (await admin.api('GET', `/admin/users/${id}`)).data;
    expect(summary).toMatchObject({ status: 'banned' });
    expect(summary.ipBans).toBeGreaterThan(0);
    const rows = (await query<{ ip_hash: Buffer; subject_hmac: Buffer }>(`SELECT ip_hash, subject_hmac FROM ip_bans`)).rows;
    expect(rows.every((r) => r.ip_hash.length === 32 && r.subject_hmac.length === 32)).toBe(true);
    expect(JSON.stringify(rows)).not.toContain(id);

    await liftAndCheck(id);
  });

  it('many reporters: the account is banned with its IP', async () => {
    const target = await start('reported');
    const reporter = await start('fifth reporter');
    const id = await userId(target);
    const chatId = await expectMatch(target, reporter, () => target.join('mutual'), () => reporter.join('mutual'));
    // Four earlier reports from four different people…
    const caseRow = await one<{ id: string }>(`INSERT INTO moderation_cases (chat_id, kind, subject_user_id, retain_until) VALUES ($1, 'chat', $2, now() + interval '30 days') RETURNING id`, [chatId, id]);
    for (let i = 0; i < 4; i++) {
      const other = await one<{ id: string }>(`INSERT INTO users DEFAULT VALUES RETURNING id`);
      await query(`INSERT INTO case_events (case_id, source, reason, reporter_id, reported_id) VALUES ($1, 'report', 'report.harassment', $2, $3)`, [
        caseRow!.id,
        other!.id,
        id,
      ]);
    }
    // …and the fifth.
    expect((await reporter.api('POST', `/chats/${chatId}/report`, { reason: 'harassment' })).status).toBe(200);
    expect((await one<{ status: string }>(`SELECT status FROM users WHERE id = $1`, [id]))?.status).toBe('banned');
    await expectIpBanned(reporter);
    await liftAndCheck(id);
  });
});

describe('auto-deletion with the snapshot-on-report exception', () => {
  it('keeps a copy of a reported chat after the chat itself is deleted', async () => {
    expect((await T.api('POST', `/chats/${supportChat}/report`, { reason: 'other', note: 'testing the report flow' })).status).toBe(200);
    await query(`UPDATE chats SET expires_at = now() - interval '1 second' WHERE id = $1`, [supportChat]);
    const deleted = T.next('chat:deleted');
    await sweep();
    expect((await deleted).chatId).toBe(supportChat);
    expect(await one(`SELECT 1 FROM chats WHERE id = $1`, [supportChat])).toBeNull();
    const snap = await one<{ transcript_enc: string }>(
      `SELECT s.transcript_enc FROM moderation_snapshots s JOIN moderation_cases c ON c.id = s.case_id WHERE c.chat_id = $1`,
      [supportChat],
    );
    expect(snap).not.toBeNull();
    expect(snap!.transcript_enc).not.toContain('vent');
    expect((await T.api('GET', `/chats/${supportChat}`)).status).toBe(404);
  });

  it('warns before deletion, resets on a new message and deletes on read once expired', async () => {
    const a = await start('expA');
    const b = await start('expB');
    const chatId = await expectMatch(a, b, () => a.join('mutual'), () => b.join('mutual'));
    await query(`UPDATE chats SET expires_at = now() + interval '10 minutes' WHERE id = $1`, [chatId]);
    const warning = a.next('chat:expiry_warning');
    await sweep();
    expect((await warning).chatId).toBe(chatId);
    const reset = a.next('chat:expiry_reset');
    await b.send(chatId, 'still here');
    expect((await reset).chatId).toBe(chatId);
    await query(`UPDATE chats SET expires_at = now() - interval '1 second' WHERE id = $1`, [chatId]);
    expect((await a.api('GET', `/chats/${chatId}`)).status).toBe(404);
  }, 15_000);
});

describe('access keys and forgetting', () => {
  it('restores the same identity on another device with the access key', async () => {
    const key = (await T.api('POST', '/me/access-key')).data.accessKey as string;
    const handle = (await T.api('GET', '/me')).data.profile.handle;
    const phone = new Browser('phone');
    expect((await phone.api('POST', '/auth/restore', { accessKey: key.replace(/-/g, ' ') })).status).toBe(200);
    expect((await phone.api('GET', '/me')).data.profile.handle).toBe(handle);
    expect((await new Browser('guess').api('POST', '/auth/restore', { accessKey: 'AAAA-BBBB-CCCC-DDDD' })).status).toBe(401);
  });

  it('forgets an identity completely', async () => {
    const F = await start('forget');
    const id = await userId(F);
    expect((await F.api('POST', '/me/delete')).status).toBe(200);
    expect(await one(`SELECT 1 FROM users WHERE id = $1`, [id])).toBeNull();
    expect((await F.api('GET', '/me')).status).toBe(401);
  });
});
