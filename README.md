# Tiho: anonymous peer-support chat

A non-profit website where people talk through their problems one-on-one, privately and
anonymously, with another user or a certified Trained Volunteer. Bulgarian by default, English
included. Built from [`PROMPT.md`](PROMPT.md).

* **No accounts**: no sign-up, username, password or e-mail. People pick an age group and start;
  they get a generated handle and a colour-and-shape avatar. An optional *access key* moves that
  anonymous identity to another device (required for Trained Volunteers).
* Under-18s and adults are in **separate matching pools**. Under-18s only meet other under-18s or
  Trained Volunteers (enforced in code *and* in the database).
* Every message is filtered **before delivery** for phone numbers, e-mails, links, handles and
  addresses, in Cyrillic, Bulgarian written in Latin letters, and English, including obfuscations.
* Grooming-pattern and crisis detection, reports, blocks and a prioritised moderation queue.
* Chats are **permanently deleted** after 5 hours of silence. Reported chats are copied to the
  moderation store first.

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for the schema and design, and
[`docs/STEPS.md`](docs/STEPS.md) for build notes and **what still needs a human decision**.

## Run it locally

Requirements: Node.js 22.12+ (tested on 26), Docker Desktop.

```bash
npm install
docker compose up -d postgres redis     # PostgreSQL 17 + Redis 7
npm run seed                            # demo accounts + an admin (development only)
npm run dev                             # API on :4000, website on http://localhost:3000
```

Migrations run automatically when the server starts. `.env` is optional in development: every
setting has a safe default (see [`.env.example`](.env.example)).

If PostgreSQL or Redis is already installed on your machine, ports 5432 / 6379 are taken and the
app talks to the wrong database ("password authentication failed"). Pick other ports in `.env`:

```bash
POSTGRES_PORT=5433
REDIS_PORT=6380
DATABASE_URL=postgres://liberhack:liberhack@127.0.0.1:5433/liberhack
REDIS_URL=redis://127.0.0.1:6380
```

**Try it:** press *Start talking*, pick an age group and you're in. To chat with yourself, open
a second browser (or a private window) and start there too, with the same age group.

**Demo identities** (paste the key at <http://localhost:3000/restore>):

| Who | Access key |
| --- | --- |
| Adult 1 / Adult 2 | `ADLT-AAAA-2222-2222` / `ADLT-BBBB-2222-2222` |
| Teen 1 / Teen 2 (under 18) | `TEEN-AAAA-2222-2222` / `TEEN-BBBB-2222-2222` |
| Trained Volunteer | `VLNT-AAAA-2222-2222` |

**Admin:** <http://localhost:3000/admin/login>, user `admin`, password `dev-admin-password`.
`npm run seed` prints a QR code for an authenticator app, or run `npm run seed -- --code` to print
the current 6-digit code.

Create real admins with:

```bash
npm run admin:create -- --username alex --role admin      # or --role moderator
```

## Everything in Docker (production-like)

```bash
cp .env.example .env    # then fill in the four secrets (command is in the file)
docker compose --profile full up --build
```

The site is served by Caddy on <http://localhost:8080>. Set `SITE_ADDRESS` in
`docker-compose.yml` to your domain for automatic HTTPS.

## Tests

```bash
npm test                                          # filter engine (299) + server unit tests
npm run test:integration -w @liberhack/server     # end-to-end against Postgres + Redis
npm run build                                     # type-checks and builds the website
```

The integration test boots the API in-process and checks the safety-critical paths. It covers
the age pools (including the database trigger), PII blocking and strike escalation, the confirm
step for soft warnings, crisis banners for both people, strict-mode grooming flags with
snapshots, volunteer matching for minors, access keys and "forget me", the course and quiz, admin 2FA with replay protection,
the audit log, encrypted identities, and deletion with the snapshot-on-report exception.

## Where to change things

| What | Where |
| --- | --- |
| Filter patterns, word lists, thresholds (bg / bgLatn / en) | `packages/filters/config/filter-rules.ts` |
| Helpline numbers (per country) | `packages/shared/src/helplines.ts` |
| All interface text, course pages, quiz, legal drafts | `apps/web/messages/bg.json`, `en.json` |
| Quiz answer key | `apps/server/src/volunteers/training.ts` |
| Topics | `packages/shared/src/topics.ts` (+ labels in messages) |
| Timers, limits, retention, probation | environment variables (`.env.example`) |
| Database schema | `apps/server/db/migrations/` |

To add a language: add its code to `LOCALES` in `packages/shared/src/constants.ts` and create
`apps/web/messages/<code>.json` with the same keys as `bg.json`.
