# Architecture

SafeSpace (working name) is an anonymous, one-on-one peer-support chat. This document is
the "propose the schema and folder structure first" step from [`PROMPT.md`](PROMPT.md).

## Stack

| Part | Choice | Why |
| --- | --- | --- |
| Web | Next.js 16 (App Router), React 19, Tailwind 4, next-intl 4 | Calm, mobile-first UI; all text in `apps/web/messages/*.json` (Bulgarian default, English) |
| API | Node.js + Express 5 + Socket.IO 4 (TypeScript, run with `tsx`) | REST for pages, WebSockets for chat, matching and volunteer availability |
| Database | PostgreSQL 17 | Accounts, chats, messages, moderation |
| Ephemeral state | Redis 7 (no persistence) | Matching queues (one per mode: talk / listen / mutual), rate limits with hashed IPs, each account's recent IP hashes (`IP_TRACK_DAYS`), strike and banned-word counters, Socket.IO adapter |
| Jobs | BullMQ | One repeatable "sweep" job: expiry warnings, deletion, retention purge |
| Dev / deploy | Docker Compose (+ Caddy for HTTPS) | `docker compose up -d postgres redis` for development |

## Folder structure

```
SafeSpace/
├─ docker-compose.yml, Caddyfile, .env.example
├─ docs/
│  ├─ PROMPT.md                  the brief
│  ├─ ARCHITECTURE.md            this file
│  ├─ STEPS.md                   build notes + decisions
│  └─ brand/logo-sheet.png       the logo (mark, wordmark, on-dark and app-icon versions)
├─ scripts/
│  ├─ dev.mjs                    `npm run dev`: API + website together
│  └─ demo.ps1                   showcase: whole app in Docker, on Wi-Fi, a public link or your domain
├─ packages/
│  ├─ shared/                    types and constants used by web and server
│  │  └─ src/ topics.ts · avatar.ts · helplines.ts (per country) · protocol.ts · constants.ts
│  └─ filters/                   the message safety engine (no I/O, fully unit-tested)
│     ├─ config/filter-rules.ts  ← THE editable rule file (bg / bgLatn / en + thresholds)
│     ├─ src/ normalize.ts · compile.ts · engine.ts · detectors/{phone,contact,address}.ts
│     └─ test/                   299 tests in Cyrillic, Bulgarian-in-Latin and English
├─ apps/
│  ├─ server/
│  │  ├─ db/migrations/001_init.sql     the schema below
│  │  ├─ src/
│  │  │  ├─ index.ts, app.ts, config.ts, db.ts, redis.ts, migrate.ts, audit.ts
│  │  │  ├─ auth/          sessions (hashed tokens), middleware (CSRF origin check)
│  │  │  ├─ users/         signup, profile, reroll, delete, notices
│  │  │  ├─ matching/      pairing.ts (pure age-pool rules) · queue.ts (Redis queues + matcher)
│  │  │  ├─ chat/          service.ts (create/read/end/delete) · messages.ts (filter pipeline)
│  │  │  ├─ moderation/    cases + snapshots, reports, admin actions, priority
│  │  │  ├─ volunteers/    course structure + answer keys (3 quiz sets), approval, probation, ratings, strikes
│  │  │  ├─ realtime/      Socket.IO server
│  │  │  ├─ jobs/          BullMQ sweep
│  │  │  ├─ routes/        auth, me, chats, volunteer, meta, admin
│  │  │  └─ scripts/       migrate, create-admin, seed (dev only)
│  │  └─ test/             unit tests + integration/e2e.test.ts
│  └─ web/
│     ├─ messages/bg.json, en.json      every user-facing string
│     └─ src/app/(site)/…  landing, start, restore, profile, talk, chat/[id], chat/[id]/done,
│                          settings, volunteer, help, terms, privacy
│        src/app/admin/…   login, queue, cases/[id], users/[id], applications, audit
└─ scripts/dev.mjs         runs server + web together
```

## Database schema

`apps/server/db/migrations/001_init.sql` is the source of truth. Summary:

| Table | Holds | Notes |
| --- | --- | --- |
| `users` | anonymous identity: status, suspended_until, optional `access_key_hash` (no age; migration `003`) | No username, password, e-mail, phone, birth date or IP (migration `002_accountless.sql`). Trigger blocks age-bracket changes unless an admin transaction sets `app.admin_bracket_change` |
| `profiles` | public face: generated handle, avatar colour + shape, can_help / needs_help topic slugs, style, setup_done, **aggregate** ratings | No bio, no free text. Ratings are counters only, so no record of who talked to whom survives |
| `sessions` / `admin_sessions` | SHA-256 of the cookie token, expiry | Admin sessions are separate and short (8 h) |
| `blocks` | blocker → blocked | "Never match these two again" |
| `user_notices` | warnings, suspensions, badge changes shown to the user | |
| `chats` | mode, **involves_minor**, volunteer_id, review_required, status, crisis_by, **expires_at**, expiry_warned_at | Deleted for real after inactivity |
| `chat_participants` | chat ↔ user, left / rated / reported timestamps | Trigger enforces 1:1 and the age-pool rule |
| `messages` | sender, **AES-256-GCM encrypted body** | Cascade-deleted with the chat |
| `moderation_cases` | kind (chat / probation), chat_id (**not** a foreign key), subject, involves_minor, against_volunteer, priority, reasons, status, retain_until | Outlives the chat |
| `case_events` | each report / auto-flag: source, reason, reporter, reported, encrypted evidence | |
| `moderation_snapshots` | encrypted copy of the transcript + participant handles/brackets | Deleted when the case closes or `retain_until` passes |
| `admins` | username, password hash, encrypted TOTP secret, last used TOTP step, role | Created by CLI only |
| `admin_audit_log` | every admin action and every time chat content is opened | Append-only (trigger rejects UPDATE/DELETE) |
| `volunteer_applications` | course progress, quiz attempts / best score, decision | |
| `ip_bans` | `HMAC(key, IP)` (IPv6: the /64) and `HMAC(key, account id)` of accounts banned for many reports (`IP_BAN_REPORTERS`) or many banned words (`ABUSE_BAN_AT`) | No IP and no account id stored. Lasts until a moderator lifts the account's ban, which deletes the rows. Refused: `/api/auth`, `/me`, `/chats`, `/volunteer` and sockets; the admin area stays reachable |
| `volunteers` | status (probation / active / suspended / revoked), probation_remaining, ratings, strikes | Each removal of the badge is a strike: a wait and a new quiz, a longer wait and a harder quiz, then out for good |
| `restricted.volunteer_identities` | **separate schema**, identity encrypted with its own key, linked by `HMAC(key, user_id)` | Without the HMAC key nobody can tell which account an identity belongs to |

### How the three modes and one-on-one chats are modelled

Migration `003_modes_without_ages.sql` removed age groups everywhere (column, triggers, chat and case
flags) and introduced:

* three Redis queues, `mq:talk`, `mq:listen`, `mq:mutual`;
* `chats.kind` = `support` (one talker + one listener) or `mutual` (two people in free conversation);
* `chat_participants.role` = `talker` / `listener` / `mutual`;
* a trigger, `enforce_one_on_one`, that refuses a third participant and any role mix other than
  talker + listener or mutual + mutual.

`matching/pairing.ts` (pure, unit-tested) pairs `talk` with `listen` and `mutual` with `mutual`,
oldest-first, preferring the best topic fit (the talker's needs against the listener's strengths).
Blocked pairs and the last partner are skipped, and only people with an open connection are matched.
Volunteers are matched with other people first; two volunteers are paired with each other only after
`VOLUNTEER_PAIR_AFTER_SECONDS` of waiting. A listener with a valid Trained Volunteer badge becomes the
chat's volunteer (badge, probation review). Because ages are unknown, every chat uses the stricter filter rules (`FILTER_MODE=strict`).

### How volunteer status is modelled

`volunteer_applications` (training → awaiting_review → approved / rejected) leads to a
`volunteers` row with `status = probation` and `probation_remaining = N`. Each finished
volunteer chat with messages creates a low-priority `probation` case with a snapshot and
decrements the counter. At zero, the status becomes `active`. The badge shows while the status is
`probation` or `active`. Admins can suspend, revoke or reinstate it instantly, which also ends any
chat where the person is acting as the volunteer. The verified identity lives in
`restricted.volunteer_identities` and is shown only to the `admin` role, with every view audited.

### How moderation snapshots are modelled

Reports and auto-flags call `flagChat()`, which in **one transaction** creates or extends the open
case for that chat, adds a `case_events` row (with the blocked text as encrypted evidence), recomputes
priority and **copies the whole conversation** into `moderation_snapshots`. Before any chat is
deleted (by the sweep job or by the expiry check on read), `preserveEvidenceBeforeDelete()` refreshes
the copy for every open case, so nothing written later is lost. Closing a case deletes the snapshot
and clears evidence. A sweep also purges copies past `retain_until`
(`MODERATION_MAX_RETENTION_DAYS`), whichever comes first.

Queue priority: `1000` if a minor is involved, `+500` if the subject is the chat's volunteer, plus
the weight of the most serious reason and the number of events (`moderation/priority.ts`).

## Message pipeline

```
browser ── chat:send ──▶ rate limit ─▶ membership / chat active ─▶ filters (packages/filters)
   ▲                                                                  │
   │   ack: ok | needs_confirm(warnings) | blocked(code, strikeLevel) ◀┤
   │                                                                  ▼
   └── chat:message (both people) ◀── store (encrypted) + reset 5 h timer ◀── deliver
                                   └─ flag + snapshot · crisis banners · personal-question reminder
```

The filter turns each message into several normalised views (Cyrillic with Latin look-alikes
fixed, transliterated Latin with shlyokavitsa folded, English with leetspeak undone, spaced
letters joined, invisible characters removed). It then runs detectors for phone numbers (digits
and number words in all three styles), e-mails (including "at/dot", "маймунка/точка"), links,
social handles, street addresses, soft warnings, grooming categories and crisis phrases.

## Identity without accounts

There is no sign-up. `POST /api/auth/start` (terms + captcha, no age) creates an anonymous
`users` row and a session cookie. That cookie *is* the identity. `POST /api/me/access-key`
creates a random key (shown once, only its SHA-256 is stored), and `POST /api/auth/restore`
uses it to bring the identity to another device. Volunteers must have a key, because their verified
badge must survive a cleared browser. "Forget me" deletes the identity outright.

Trade-off, stated plainly: without accounts, someone who clears their cookies starts over with a
new identity. That is also a way around a ban. The
captcha and the hashed-IP rate limit on `/start` slow this down. Moderation acts on the identity
in front of it, and repeat offenders reappear in the queue through the filters and reports.

## Privacy by design

* No IPs in PostgreSQL. Rate limits use `sha256(salt | day | ip)` as a Redis key with expiry.
  Redis runs without persistence, Caddy writes no access log and the API has no request logging.
* Message bodies, snapshots, evidence, TOTP secrets and volunteer identities are encrypted with
  AES-256-GCM (separate key for identities). Passwords and recovery codes use argon2id.
* Internal account ids are never sent to browsers. The partner only sees a handle, avatar, topics,
  style, aggregate trust signals and the badge.
* Cookies are httpOnly + SameSite. State-changing requests require an allowed `Origin`.
  WebSocket handshakes check `Origin` too.
