# Build notes, step by step

The build order from [`PROMPT.md`](PROMPT.md), each with a short explanation and **what still needs a human
decision**. A consolidated checklist is at the end.

---

## 1. Starting (no accounts) and profiles (with age bracket)

**Built:** there are **no accounts and no age groups**. The chat entry screen asks only for acceptance of
the terms, protected by a hashed-IP rate limit (10/hour) and Cloudflare Turnstile when
`TURNSTILE_SECRET_KEY` is set. It creates an anonymous identity kept in an httpOnly cookie. The age
bracket is locked: there is no endpoint to change it, and a DB trigger enforces this. Each identity
gets a generated handle (`QuietFox4821`) and a colour + shape avatar. There is no free text and no
uploads. People can reroll both, and "Forget me" deletes everything. An optional **access key**
(shown once) restores the identity on another device; Trained Volunteers must have one. The profile
shows topic tags (fixed list), a listen / advice style, aggregate trust signals and the volunteer
badge.

*Files:* `apps/server/src/users/*`, `routes/auth.ts`, `routes/me.ts`, `db/migrations/002_accountless.sql`,
web `start`, `restore`, `profile`, `settings`.

**Needs a human decision**
- The **site name**: "SafeSpace / SafeSpace" is a working name (`brand.name` in `messages/*.json`).
- The trade-off of having no accounts: clearing cookies gives a fresh identity (ban evasion). Is captcha + rate limiting enough, or should starting require more friction?
- Turnstile keys for production.
- The topic list (`packages/shared/src/topics.ts`) and handle word lists (`avatar.ts`).

## 2. Matching with separate pools

**Built (updated):** three modes, each a Redis queue: *"Имам нужда да бъда изслушан"* (talk) ↔ *"Искам да
изслушам някого"* (listen), and *"Свободен разговор"* (mutual) ↔ mutual. Every chat is exactly two people,
enforced in code and by a database trigger. The waiting screen shows how many people wait on the other
side and has a cancel button. The chat shows who shares and who listens. Blocks and the last partner are
never re-matched; one person is in at most one chat.
*Files:* `apps/server/src/matching/*`, web `talk`.

**Needs a human decision**
- **Age groups were removed on request**: minors and adults can now be matched with each other. All chats use
  the strict (child-safe) filter rules to compensate, but this is a deliberate safety trade-off to review.
- What happens when many people want to be heard and few want to listen (queues can grow on one side).

## 3. Real-time chat

**Built:** Socket.IO with cookie auth and an Origin check. Chat is text only. Each new chat shows
the privacy reminder, the "peer support, not therapy" disclaimer and the screenshot warning (plus
a review notice in volunteer chats). There are typing indicators, report, block and leave (leaving
ends the chat for both), and history on reload. The Redis adapter lets several server instances
share events.

*Files:* `apps/server/src/realtime/io.ts`, `chat/*`, web `chat/[id]`.

**Needs a human decision**
- Maximum message length (2000) and message rate limit (15 per 10 s).

## 4. Private-information filter (with tests)

**Built:** `packages/filters`. It blocks phone numbers (digits, spaced digits, number words in
Cyrillic, Latin-script Bulgarian and English, "double five", mixed forms), e-mails ("at/dot",
"[at]", "маймунка/точка", "kliomba/tochka"), links (including "dot com", "точка бг", `t.me/`),
social handles (`@name`, "insta: name_07") and street addresses (ул./бл./вх./ап., "221B Baker
Street"). It warns and asks to confirm for "my name is", "I live in", "my school is", "I work at",
"add me", "DM me" and their Bulgarian and transliterated forms. Repeated attempts trigger a
stronger warning (3) and then an automatic account flag (5 within 24 h). All patterns, word lists
and thresholds are in **one file**: `packages/filters/config/filter-rules.ts`, organised by
language. **299 unit tests** cover positive and negative examples in all three writing styles.

**Needs a human decision**
- **Word lists** need review by native-speaking moderators and child-safety specialists
  (especially slang, regional spellings and false positives).
- Thresholds: phone digits (7), strike levels (3 / 5 per 24 h), personal-question flagging (3 normal / 1 strict).

## 5. Auto-deletion job with the snapshot-on-report exception

**Built:** every message resets `expires_at = now + 5 h`. A BullMQ repeatable job (every 60 s)
sends the warning 30 minutes before expiry and permanently `DELETE`s expired chats (messages
cascade). Expiry is also checked on every read. Reports and auto-flags copy the chat into the
moderation store immediately, and the copy is refreshed again right before deletion. Copies are
deleted when the case closes or after `MODERATION_MAX_RETENTION_DAYS` (default 30), whichever
comes first. Users are told plainly that the other person can still screenshot.

*Files:* `apps/server/src/jobs/scheduler.ts`, `chat/service.ts`, `moderation/service.ts`.

**Needs a human decision**
- Maximum retention for moderation copies (legal input needed).
- Whether a short decision record (without content) may be kept after a case closes (currently yes).

## 6. Safety: crisis detection, grooming patterns, report and block

**Built:** crisis phrases in all three styles show a helpline banner to the writer and a "how to
respond supportively" banner to the other person, and the banner stays up on reload. Grooming
categories are age, school and location questions, appearance questions, checking whether the
child is alone, photo or camera requests, secrecy, meeting in person, moving to another app,
gifts and money, and sexual content. In **strict mode** (now used for every chat, since ages are unknown) these flag
sooner or are blocked. Meeting, photo and off-platform attempts are always blocked and flagged.
Explicit sexual content is always blocked. Each category's action is configurable per mode in
`filter-rules.ts`. Reports with reasons and an optional note work in the chat and on the post-chat
screen. Several distinct reporters within 7 days trigger an automatic temporary suspension
(24 h). Blocking ends the chat and prevents future matches. Helplines live in
`packages/shared/src/helplines.ts`, and a permanent "Need urgent help?" link sits in the header.

**Needs a human decision**
- **Helpline numbers.** Only 112 is filled in. Every other line is a marked placeholder and must
  be verified by the owner. (The EU-harmonised 116 111 child helpline is one candidate to
  **verify** for Bulgaria.)
- The crisis wording and supportive-response tips (ideally reviewed by a mental-health professional).
- Auto-suspension threshold (3 reporters / 7 days / 24 h) and whether it applies to volunteers too.

## 7. Moderation and admin

**Built:** admins have a separate login (own cookie, SameSite=strict, 8 h) with password plus
TOTP 2FA (replay-protected). They are created with `npm run admin:create`. There are two roles:
moderator and admin. The queue lists minors first, then reports against volunteers. Case pages
show participants, events, and an "Open conversation" button that writes an audit entry. Actions:
dismiss / close, warn, suspend N days, ban (admin), revoke / suspend / reinstate the badge, and
change the age bracket (admin; leaves the pool immediately, removes the badge if under 18). There
is a volunteer application screen and an append-only audit log of every action and every chat
opened.

*Files:* `apps/server/src/routes/admin.ts`, `moderation/*`, `audit.ts`, web `app/admin/*`.

**Needs a human decision**
- Who the moderators are, their training, and their working hours (queue response times).
- Appeal process and statements of reasons (EU Digital Services Act).
- Whether to report certain cases to authorities, and the procedure for doing so.

## 8. Trained Volunteer certification and badge

**Built:** adults apply from Settings. The course has five pages (active listening, role and
boundaries, recognising a crisis, protecting privacy, staying on the platform) and a 10-question
quiz. The answer key is server-side only, the pass mark is 80 %, and there is a 60-minute
cooldown after a failed attempt. After passing, the applicant sees an **application code** to
quote when arranging the identity check outside the chat. An admin records the verified identity
(encrypted, separate schema, no document numbers) and approves. Volunteers start on probation
(the first N chats are snapshotted for review), set their availability and a daily cap, and can
end any chat. The badge reads "Trained Volunteer" with the tooltip "Trained volunteer, not a
psychologist or therapist." Reports against volunteers go to the top of the queue.

**Needs a human decision**
- **Course content and quiz**: written by developers; needs review by a trainer or psychologist.
- How identity verification happens in practice (video call? partner organisation?) and the
  contact address shown to applicants (`[volunteer contact e-mail]` in `messages/*.json`).
- Probation length (10 chats), default and maximum daily cap (120 / 240 min).
- Ongoing supervision and support for volunteers (debriefs, escalation contact).

---

## Consolidated checklist before launch

- [ ] Site name and visual identity (`brand.name`, logo).
- [ ] **Verified helpline numbers** in `packages/shared/src/helplines.ts` (only 112 is filled in).
- [ ] **Legal texts**: terms of use and privacy policy are marked DRAFT with `[placeholders]`
      (organisation details, contact e-mail, hosting provider, retention period, legal bases,
      age of digital consent per country, DSA complaint handling). A lawyer must review them.
- [ ] **Filter word lists** reviewed by native-speaking moderators and child-safety experts.
- [ ] Crisis banner wording and volunteer course reviewed by a mental-health professional.
- [ ] Volunteer identity-check procedure and contact address.
- [ ] Moderator team, roles, response times, escalation to authorities.
- [ ] Production secrets (`DATA_ENCRYPTION_KEY`, `IDENTITY_ENCRYPTION_KEY`, `IDENTITY_HMAC_KEY`,
      `RATE_LIMIT_SALT`), Turnstile keys, a domain for Caddy (automatic HTTPS), disk encryption
      and backups policy (backups must respect the deletion promises).
- [ ] Thresholds: retention days, report auto-suspension, strike limits, probation length, caps.
