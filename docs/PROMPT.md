# PROJECT PROMPT: Anonymous Peer-Support Chat Website

## Goal
Build a non-profit website where people can talk through their problems one-on-one, privately and anonymously, either with another user (peer support) or with a certified trained volunteer.

- No one can see who anyone really is. No names, no photos, no personal details.
- Open to all ages, **but adults and minors are kept in separate matching pools** (see "Age pools" below).
- Interface languages: Bulgarian (default) and English, using an i18n library so more languages can be added later. All user-facing text lives in translation files.

---

## Accounts and profiles
- Signup uses only a username and password (or an email stored hashed and never shown to anyone). Do not ask for phone numbers, social logins, real names, or birth dates.
- At signup the user picks an **age bracket only**: "Under 18" or "18 or older". No exact age or birth date. The bracket cannot be changed by the user afterwards (only by an admin) to stop people switching pools.
- Protect signup with rate limiting and a privacy-friendly CAPTCHA (e.g. hCaptcha or Cloudflare Turnstile) to slow down bots and ban evasion.
- Each user gets an auto-generated anonymous handle (for example "QuietFox4821") and an auto-generated avatar made from a color and a shape, never a photo.
- Users cannot type their own display name or upload any image.
- The profile has no bio field. It shows only:
  - Tags for topics they can help with (for example school stress, breakups, work burnout, loneliness).
  - Tags for topics they need help with.
  - A style choice: "just listen" or "give me advice".
  - Light trust signals such as "helped X people" and an average rating from past chats, with no identity attached.
  - The **Trained Volunteer badge**, if certified (see below).
- Users can reroll their handle and avatar and can delete their account. Bans, reports and blocks are tied to the internal account ID, so rerolling does not reset them.

---

## Age pools (child safety)
- Users in the "Under 18" bracket are matched **only** with other under-18 users or with certified Trained Volunteers.
- Adult users who are not certified volunteers are **never** matched with under-18 users, in random or topic-based matching.
- Do not show the other person's age bracket in the chat UI.
- Chats involving an under-18 user get stricter filtering (see "Grooming-pattern detection").

---

## Trained Volunteers (certification and badge)
- Any adult user can apply to become a Trained Volunteer from Settings.
- Requirements:
  1. Must be in the 18+ bracket.
  2. Complete an in-site training module (pages of content plus a quiz) covering: active listening, boundaries ("you are not a therapist, you do not give medical advice"), recognising a crisis and pointing people to helplines, never asking for or sharing personal details, and never moving a conversation off the platform.
  3. Pass the quiz.
  4. **Manual approval by an admin**, including identity verification done outside the chat system. Store the volunteer's verified identity in a separate, encrypted table that only admins can access. It must never be linked to anything visible to other users.
- After approval the volunteer is on **probation** for their first N chats (configurable). During probation an admin can review those chats.
- The badge reads "Trained Volunteer" with a tooltip: "Trained volunteer, not a psychologist or therapist."
- Reports against a volunteer go to the top of the moderation queue. An admin can suspend or revoke the badge instantly.
- Volunteers can set availability (online/offline), have a configurable daily cap on chat hours, and can end any chat.
- Matching option for all users: **"Talk only to a Trained Volunteer"**. If none are available, show the waiting time and the helpline banner while they wait.

---

## Matching
- Random pairing: the user taps "Talk to someone" and is matched with another waiting user in their allowed pool.
- Topic-based pairing: match using the profile tags and the listening/advice style.
- Volunteer pairing: match only with an available Trained Volunteer.
- Chats are strictly one-on-one. There is no public feed and no post board.
- Blocking someone ends the chat and ensures the two are never matched again.

---

## Chat
- Real-time, text-only chat (WebSockets).
- No images, files, links, or voice.
- Show a reminder at the start of every chat: "Never share your name, location, school, workplace, or contact details."
- Show the disclaimer: "This is peer support, not therapy or professional help."
- Either person can leave the chat instantly.

---

## Private-information protection (runs on every message before delivery)
- Detect and block phone numbers, email addresses, links, social media handles, and street addresses, including simple obfuscations such as numbers written out in words, spaced-out digits, and "at"/"dot" spellings.
- **Must work in Bulgarian (Cyrillic), Bulgarian written in Latin letters (transliteration), and English.** For example numbers written as Bulgarian words, and app names written in Cyrillic or transliterated.
- Show the sender: "This looks like personal info, so we didn't send it."
- Warn (without hard-blocking) on phrases like "my name is", "I live in", "my school is", "I work at", "add me on", "DM me", and their Bulgarian and transliterated equivalents.
- If someone repeatedly tries to bypass the filters, show a stronger warning and then automatically flag the account for review.
- Filter rules (patterns, word lists, thresholds) live in one easy-to-edit config file, separated by language.
- Write unit tests for the filter with many positive and negative examples in all three writing styles.

---

## Grooming-pattern detection
Run on every message in addition to the private-info filter, with a stricter mode for chats involving an under-18 user. Auto-flag the chat for review (and snapshot it, see below) when messages show patterns such as:
- asking the other person's age, school, or where they live
- asking for photos or to turn on a camera
- pushing for secrecy (e.g. not telling parents or others)
- proposing to meet in person or move to another app
- sexual content

Block explicit sexual content outright. Keep the pattern lists in the same editable config system.

---

## Auto-deletion of chats
- No maximum chat length. A chat can go on as long as both people keep talking.
- Every new message resets an inactivity timer.
- If there are no messages for 5 hours (configurable), the whole chat is permanently deleted from the database, not merely hidden.
- Send a warning 30 minutes before deletion: "This chat will disappear soon unless someone writes."
- Run deletion with a scheduled background job and also check expiry on read.
- Tell users plainly that the other person could still screenshot or copy the messages.
- **Exception, so evidence is not lost:** when a chat is reported or auto-flagged, copy it into the moderation store immediately, before any deletion can happen. Users can still report from the post-chat screen as long as the chat exists.
- Moderation copies are deleted once the review is closed, or after a configurable maximum retention period, whichever comes first.

---

## Safety
- **Crisis detection** (Bulgarian, transliterated Bulgarian, and English): if a message suggests self-harm or danger, show a banner with helpline information and encourage reaching out to a trusted adult or professional. Show the same banner to the other person in the chat, with a short note on how to respond supportively.
- Helpline numbers live in a config file per country. Default for Bulgaria: emergency number 112. Leave clearly marked placeholders for other national support lines. **Do not invent phone numbers.** The project owner will fill in verified numbers.
- A permanent "Need urgent help?" link in the header leads to a page with the helplines.
- Report button in every chat and on the post-chat screen. Repeated reports lead to suspension or a ban.
- Block any attempt to move a chat toward meeting in person, sharing photos, or switching to another app. Auto-flag these for review.

---

## Moderation (admin)
- Admin roles with separate login and two-factor authentication.
- Moderation queue: reported and auto-flagged chats, sorted by priority (chats involving minors and reports against volunteers first).
- Actions: dismiss, warn, suspend, ban, revoke volunteer badge, change a user's age bracket.
- Volunteer applications screen: review the quiz result, verify identity, approve or reject.
- **Audit log** of every admin action and every time an admin opens a chat.

---

## Data and privacy rules
- Store the minimum data possible. Never log IP addresses against chat content. If IPs are needed for rate limiting, keep them only in short-lived memory (Redis with expiry), never in the database next to user or chat data.
- Passwords hashed with argon2 (or bcrypt).
- Encrypt data in transit (HTTPS) and at rest.
- Terms of use and a privacy policy, written with GDPR and the EU Digital Services Act in mind (the site will have EU users, including minors). Include a note on the age of digital consent, which differs by EU country. Mark these documents clearly as drafts that need review by a lawyer.

---

## Suggested tech stack (adjustable)
- Frontend: Next.js (React) with a clean, calm, mobile-friendly design.
- Backend: Node.js with WebSockets (Socket.IO).
- Database: PostgreSQL for accounts, chats, and messages.
- Redis for the matching queues (one per pool), inactivity timers and rate limiting.
- Background job runner (e.g. BullMQ) for chat deletion and warnings.
- Docker Compose for local development.

---

## Screens to build
1. Landing page (what the site is, what it is not, the "Need urgent help?" link)
2. Signup / login (with age bracket)
3. Profile setup (handle, avatar, tags, style)
4. Matching / waiting screen (random, topic-based, volunteer only)
5. Chat screen (with report, block, and leave)
6. Post-chat rating and report screen
7. Settings (reroll handle, delete account, apply to become a volunteer)
8. Volunteer training module and quiz
9. Helplines page
10. Admin: moderation queue, volunteer applications, audit log
11. Terms of use and privacy policy pages

---

## Instructions for the next step
1. Start by proposing the database schema and folder structure. Show how age pools, volunteer status, and moderation snapshots are modelled.
2. Then build in this order:
   1. signup and profiles (including age bracket)
   2. matching with separate pools
   3. the real-time chat
   4. the private-info filter (with tests)
   5. the auto-deletion job, with the snapshot-on-report exception
   6. safety: crisis detection, grooming-pattern detection, report and block
   7. moderation and admin
   8. Trained Volunteer certification and badge
3. Explain each step briefly and write complete, runnable code.
4. After each step, list what still needs a human decision (e.g. helpline numbers, legal texts, filter word lists).
