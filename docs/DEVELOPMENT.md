# Developer notes

The day-to-day details that used to live in the README: demo identities, admin setup, Docker, the showcase script, tests and where to change things.

## Trying it locally

Start the app as described in the [README](../README.md#run-it-locally), then open <http://localhost:3000/talk>, choose one of the three ways and accept the terms. To
chat with yourself, open a second browser (or a private window) and choose the matching option
("I need to be heard" + "I want to listen", or "Free conversation" in both).

**Demo identities** (paste the key at <http://localhost:3000/restore>):

| Who | Access key |
| --- | --- |
| Demo 1 / Demo 2 | `DEMA-AAAA-2222-2222` / `DEMB-BBBB-2222-2222` |
| Demo 3 / Demo 4 | `DEMC-CCCC-2222-2222` / `DEMD-DDDD-2222-2222` |
| Trained Volunteer | `VLNT-AAAA-2222-2222` |

**Admin:** <http://localhost:3000/admin/login>, user `admin`, password `dev-admin-password`.
`npm run seed` prints a QR code for an authenticator app, or run `npm run seed -w @safespace/server -- --code` to print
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

## Showcase demo (Windows)

`scripts/demo.ps1` starts the whole app in Docker and makes it reachable from other devices:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\demo.ps1                     # laptops on the same Wi-Fi
powershell -ExecutionPolicy Bypass -File scripts\demo.ps1 -Public             # anyone, via a random https link
powershell -ExecutionPolicy Bypass -File scripts\demo.ps1 -Domain example.org # anyone, on your own domain
powershell -ExecutionPolicy Bypass -File scripts\demo.ps1 -Stop               # stop everything
```

Add `-Build` after changing the code. `-Public` and `-Domain` need
[cloudflared](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/)
(`winget install --id Cloudflare.cloudflared`); `-Domain` also needs a one-time named-tunnel setup
(see the top of the script). Tunnel credentials stay in `~/.cloudflared/`, outside the repository.

## Tests

```bash
npm test                                          # filter engine (299) + server unit tests
npm run test:integration -w @safespace/server     # end-to-end against Postgres + Redis
npm run build                                     # type-checks and builds the website
```

The integration test boots the API in-process and checks the safety-critical paths. It covers
all three matching flows (including the one-on-one database trigger), PII blocking and strike escalation, the confirm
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

## Repository layout

| Path | What's there |
| --- | --- |
| `apps/web` | The website (Next.js). Product context for design work: `apps/web/PRODUCT.md` |
| `apps/server` | The API, chat server and background jobs |
| `packages/shared`, `packages/filters` | Shared types and constants; the message safety filter |
| `docs/` | The brief (`PROMPT.md`), architecture, build notes, and the logo (`brand/logo.svg`, plus the first concept sheet `brand/logo-sheet.png`) |
| `scripts/` | `dev.mjs` (local development) and `demo.ps1` (showcase) |

Design tooling is optional and not committed: run `npx impeccable install` to add the Impeccable
design skill for Claude Code.
