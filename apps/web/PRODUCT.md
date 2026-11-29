# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Anyone, of any age, who needs to talk something through with another person, or who wants to listen to
someone who does. The design must not lean young or old (confirmed). Visitors arrive in a vulnerable moment
as often as a curious one, mostly on phones, and often in Bulgarian.

A second audience right now: a hackathon jury, who will try the site themselves on their own laptops.

## Product Purpose

SafeSpace is a non-profit, anonymous, strictly one-on-one text chat for peer support. Someone chooses how they
want to talk and is connected with exactly one other person: another user or a certified Trained Volunteer.
Success is a person feeling heard, safely, without ever revealing who they are.

## Positioning

- No accounts at all: no sign-up, name, e-mail or password. People get a generated handle (e.g. QuietFox4821)
  and a colour-and-shape avatar, never a photo.
- Three ways to talk, always two people: "I need to be heard" ↔ "I want to listen", and "Free conversation" ↔
  "Free conversation". The chat shows who shares and who listens.
- Every message is checked *before delivery* for phone numbers, e-mails, links, handles and addresses, in
  Cyrillic, transliterated Bulgarian and English, including obfuscations.
- Chats are permanently deleted after 5 hours of silence.

## Operating Context

- Flow: home → /talk (choose a way, accept terms) → waiting for a match → /chat/[id] → post-chat screen
  (/chat/[id]/done) with rating and report.
- An optional access key moves an anonymous identity to another device (required for Trained Volunteers);
  entered at /restore.
- There is no helplines page (/help removed on request, 2026-11-29). The home page's closing section, the
  footer and the waiting screen (after a long wait) point to 112 instead. The crisis banner in chats still
  lists the numbers from packages/shared/src/helplines.ts inline.
- Separate admin area (/admin) with 2FA: moderation queue, cases, volunteer applications, audit log.
- Bulgarian is the default interface language; English is included. All copy lives in `messages/bg.json` and
  `messages/en.json`.

## Capabilities and Constraints

- Text only: no images, files, links or voice in chats.
- Crisis detection shows a helpline banner to both people; grooming-pattern detection and reports feed a
  prioritised moderation queue; block ends the chat for good.
- Reminder at the start of every chat never to share name, location, school, workplace or contacts, plus the
  disclaimer that this is peer support, not therapy.
- Age groups were removed on request: all chats use the strict, child-safe filter rules.
- Moderators can see an overview of all open chats and read any open chat's messages (decided 2026-11-28).
  Every read is written to the audit log, and users are told in the chat rules, the home page, the terms
  and the privacy policy that moderators can read conversations. Never remove that disclosure.
- Open decisions (do not invent answers): the final site name ("SafeSpace" is a working name), helpline
  numbers other than 112, legal texts (drafts with placeholders), training course content.

## Brand Commitments

- Working name "SafeSpace"; domain safespaced.site.
- Voice: warm, plain, calm, never clinical or salesy; speaks to one person ("you"), Bulgarian first.
- Emergency/crisis colour is reserved for urgent help only.

## Evidence on Hand

- No testimonials, user numbers, ratings, partners or press exist. Never fabricate them.
- Demo identities and a seeded admin exist for development only.

## Product Principles

1. Anonymity is structural, not a setting: nothing in the UI invites people to reveal who they are.
2. Calm over clever: a person in distress must understand every screen in seconds.
3. Two people, always: never imply groups, feeds, audiences or followers.
4. Help is easy to find when it is needed, and never alarmist.
5. Honest about limits: peer support, not therapy; messages can still be screenshotted.

## Accessibility & Inclusion

- All ages, including minors; plain language in both languages.
- Mobile-first; must work for people in distress (large targets, clear states, no time pressure).
