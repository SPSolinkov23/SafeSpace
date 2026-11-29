<div align="center">

<img src="docs/brand/logo.svg" alt="SafeSpace logo: two overlapping speech bubbles with a heart" width="112" height="112">

# SafeSpace

**Talk anonymously. Help each other.**

A free, non-profit website where you can talk something through, one-on-one, with another person or a
trained volunteer, without ever saying who you are.

Bulgarian by default · English included

</div>

---

## What is SafeSpace?

Sometimes you need to say something out loud to a real person, but not to anyone who knows you.
SafeSpace connects you with exactly one other person for a private text chat. You don't sign up,
you don't give a name, an e-mail or a photo, and nothing is kept after the conversation is over.

You pick how you want to talk:

| You choose | You're matched with |
| --- | --- |
| *Имам нужда да бъда изслушан*: **I need to be heard** | someone who chose *I want to listen* |
| *Искам да изслушам някого*: **I want to listen** | someone who chose *I need to be heard* |
| *Свободен разговор*: **Free conversation** | someone else who wants a free conversation |

Every chat has exactly two people. Never groups, never strangers reading along.

## Features

- **No accounts.** You get a generated name like `QuietFox4821` and an avatar made of a colour and a shape.
  An optional access key moves that identity to another device.
- **Private information is stopped before it's sent.** Phone numbers, e-mails, links, social media handles and
  addresses are caught in Cyrillic, in Bulgarian typed with Latin letters, and in English, including tricks like
  "nula osem osem", "маймунка" for `@` or "dot com".
- **Chats delete themselves.** After 5 hours of silence a chat is permanently deleted. The only exception is a
  reported chat, which is copied for moderators first.
- **Safety built in.** It detects crisis messages and shows helpline numbers to both people, flags grooming patterns,
  bans slurs, and lets you report or block someone in one tap.
- **Trained Volunteers.** People can take a short course and quiz to earn a volunteer badge.
- **Moderation dashboard.** A prioritised report queue, strikes, IP bans, two-factor sign-in for admins and an
  audit log of every admin action.
- **Bilingual.** All text lives in translation files, so adding a language means adding one file.

## Built with

| Part | Technology |
| --- | --- |
| Website | Next.js 16, React 19, Tailwind CSS 4, next-intl |
| Server | Node.js, Express 5, Socket.IO (real-time chat), Zod |
| Data | PostgreSQL 17, Redis 7 |
| Safety filter | A standalone TypeScript package (`packages/filters`) with 299 tests |
| Running it | Docker Compose, Caddy (HTTPS), Cloudflare Tunnel for the public demo |

## How hard was it to make?

SafeSpace was built for a **hackathon**, in **three days** (27–29 November 2026): about 19,000 lines across 170
files and 14 commits, with a jury waiting to try it on their own laptops at the end.

The commit history tells the story. The project started on Friday evening at 21:47, and the first working version
landed after midnight, at 00:13. Saturday went into one feature after another: the demo scripts, the public link,
the logo, moderation, ratings. Then came another night with no sleep. The full UI/UX redesign went in at **03:54**,
and the last safety feature, slur and IP bans, at **05:14** on Sunday morning. Under that kind of pressure, every
feature competed for the same few hours, and a safety feature had to be finished properly, not just made to work.

The chat itself was the easy part. Keeping it safe took most of the work.

**1. Stopping people from sharing contact details.** A simple phone-number regex is useless here. Bulgarians write
in two alphabets, often type Bulgarian in Latin letters, and anyone who wants to get around a filter will spell
digits as words, add spaces or write "at" instead of `@`. The filter had to catch all of that *before* a message is
delivered without blocking normal conversation. It became its own package with 299 tests.

**2. Making "one-on-one" really mean one-on-one.** When two people press "Start" at the same moment, a naive
matcher can put three people in a chat, or one person in two chats. Matching runs through Redis queues, and the
database itself refuses a chat with more than two people.

**3. Deleting things properly.** Promising that chats disappear is easy. Actually deleting them on time, while
keeping a copy of reported chats for moderators and logging every time an admin opens a chat, took careful design.

**4. Anonymity and safety pull in opposite directions.** With no accounts, a banned person can clear their cookies
and come back. Rate limits, captcha support, IP bans and strikes make that harder. After age groups were removed,
every chat uses the strict, child-safe filter rules.

**5. Getting the look right.** The interface was redesigned from scratch more than once. It started green (see the
first [logo sheet](docs/brand/logo-sheet.png)), tried a bold cobalt style that was rolled back, and ended up warm
and calm: paper tones and terracotta. Even the font was swapped late: the first ones only drew Russian-style
Cyrillic, so the site now uses Sofia Sans, made by a Bulgarian type studio, with proper Bulgarian letter shapes.
For someone opening the site at a bad moment, details like that matter.

## Run it locally

You need **Node.js 22.12+** and **Docker Desktop**.

```bash
npm install
docker compose up -d postgres redis     # PostgreSQL + Redis
npm run seed                            # demo accounts and an admin (first time only)
npm run dev                             # website on http://localhost:3000, API on :4000
```

Then open <http://localhost:3000/talk>. To chat with yourself, use a second browser or a private window and pick
the matching option.

To run everything in Docker (production-like):

```bash
cp .env.example .env    # fill in the secrets, the command is in the file
docker compose --profile full up --build
```

Demo access keys, the admin login, the showcase script, tests and where to change things are all in
[`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md).

## Project structure

```
apps/web           the website (Next.js)
apps/server        the API, real-time chat and background jobs
packages/shared    shared types, constants, helplines and topics
packages/filters   the private-information safety filter
docs/              the original brief, architecture, build notes and branding
scripts/           local development and demo scripts
```

## Learn more

- [`docs/PROMPT.md`](docs/PROMPT.md): the original brief
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md): database schema and design decisions
- [`docs/STEPS.md`](docs/STEPS.md): build notes, and what still needs a human decision before launch
- [`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md): developer notes

---

<div align="center">

SafeSpace is peer support, not therapy. If you are in danger, call **112**.

</div>
