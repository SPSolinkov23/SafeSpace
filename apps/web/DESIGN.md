---
name: SafeSpace
description: Anonymous one-to-one conversation on warm plaster paper, where the chat itself is the picture and it plays out like a real one.
colors:
  plaster: "#f6f0eb"
  paper-white: "#fdf9f4"
  clay: "#ece2da"
  hairline: "#dccfc4"
  hairline-soft: "#e9dfd6"
  brown-ink: "#2c2325"
  muted-earth: "#6b5c55"
  terracotta: "#b04f27"
  terracotta-deep: "#923f1c"
  terracotta-wash: "#f4dccb"
  on-terracotta: "#fff8f1"
  sand-bubble: "#f0e4d7"
  sand-line: "#e2d1c0"
  ochre: "#b97a22"
  alarm-crimson: "#a8243c"
  alarm-wash: "#f7e0e2"
  caution-wash: "#f5e6c0"
  caution-ink: "#5c4207"
  band-brown: "#2e221d"
  band-terracotta: "#e58a5c"
typography:
  display:
    fontFamily: "Sofia Sans Variable, sans-serif"
    fontSize: "clamp(2.6rem, 1.2rem + 5vw, 5.1rem)"
    fontWeight: 700
    lineHeight: 1.04
    letterSpacing: "-0.026em"
  headline:
    fontFamily: "Sofia Sans Variable, sans-serif"
    fontSize: "2.75rem"
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: "-0.018em"
  page-title:
    fontFamily: "Sofia Sans Variable, sans-serif"
    fontSize: "clamp(1.75rem, 1.2rem + 2vw, 2.4rem)"
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: "-0.018em"
  numeral:
    fontFamily: "Sofia Sans Variable, sans-serif"
    fontSize: "2rem"
    fontWeight: 700
    lineHeight: 1
    fontFeature: "\"tnum\""
  title:
    fontFamily: "Sofia Sans Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.375
  lead:
    fontFamily: "Sofia Sans Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 400
    lineHeight: 1.625
  body:
    fontFamily: "Sofia Sans Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.625
  bubble:
    fontFamily: "Sofia Sans Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 400
    lineHeight: 1.375
  label:
    fontFamily: "Sofia Sans Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 560
    lineHeight: 1.1
  caption:
    fontFamily: "Sofia Sans Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.45
rounded:
  check: "0.45rem"
  bubble-tail: "0.4rem"
  input: "0.8rem"
  notice: "1rem"
  bubble: "1.25rem"
  panel: "1.25rem"
  composer: "1.5rem"
  pill: "999px"
spacing:
  gutter: "16px"
  gutter-wide: "24px"
  bubble-gap: "14px"
  stack: "32px"
  section: "64px"
  section-wide: "80px"
  closing: "112px"
components:
  button-primary:
    backgroundColor: "{colors.terracotta}"
    textColor: "{colors.on-terracotta}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "0 28px"
    height: "48px"
  button-primary-hover:
    backgroundColor: "{colors.terracotta-deep}"
  button-primary-disabled:
    backgroundColor: "transparent"
    textColor: "{colors.muted-earth}"
  button-quiet:
    backgroundColor: "transparent"
    textColor: "{colors.brown-ink}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "0 24px"
    height: "48px"
  button-quiet-hover:
    backgroundColor: "{colors.paper-white}"
  button-danger:
    backgroundColor: "transparent"
    textColor: "{colors.alarm-crimson}"
    rounded: "{rounded.pill}"
    padding: "0 20px"
    height: "44px"
  button-danger-hover:
    backgroundColor: "{colors.alarm-wash}"
  bubble-mine:
    backgroundColor: "{colors.terracotta}"
    textColor: "{colors.on-terracotta}"
    typography: "{typography.bubble}"
    rounded: "{rounded.bubble}"
    padding: "12px 18px"
  bubble-theirs:
    backgroundColor: "{colors.sand-bubble}"
    textColor: "{colors.brown-ink}"
    typography: "{typography.bubble}"
    rounded: "{rounded.bubble}"
    padding: "12px 18px"
  role-pill:
    backgroundColor: "{colors.paper-white}"
    textColor: "{colors.brown-ink}"
    typography: "{typography.caption}"
    rounded: "{rounded.pill}"
    padding: "4px 14px"
  choice-card:
    backgroundColor: "{colors.paper-white}"
    textColor: "{colors.brown-ink}"
    rounded: "{rounded.panel}"
    padding: "24px"
  choice-card-hover:
    backgroundColor: "{colors.clay}"
  choice-card-selected:
    backgroundColor: "{colors.terracotta-wash}"
  input:
    backgroundColor: "{colors.paper-white}"
    textColor: "{colors.brown-ink}"
    rounded: "{rounded.input}"
    padding: "10px 14px"
    height: "46px"
  composer:
    backgroundColor: "{colors.paper-white}"
    textColor: "{colors.brown-ink}"
    rounded: "{rounded.composer}"
    padding: "6px 6px 6px 16px"
  chip:
    backgroundColor: "{colors.paper-white}"
    textColor: "{colors.brown-ink}"
    rounded: "{rounded.pill}"
    padding: "0 14px"
    height: "36px"
  chip-selected:
    backgroundColor: "{colors.terracotta-wash}"
  notice-urgent:
    backgroundColor: "{colors.alarm-wash}"
    textColor: "{colors.brown-ink}"
    rounded: "{rounded.notice}"
    padding: "14px 18px"
  notice-warn:
    backgroundColor: "{colors.caution-wash}"
    textColor: "{colors.caution-ink}"
    rounded: "{rounded.notice}"
    padding: "14px 18px"
  notice-calm:
    backgroundColor: "{colors.terracotta-wash}"
    textColor: "{colors.brown-ink}"
    rounded: "{rounded.notice}"
    padding: "14px 18px"
---

# Design System: SafeSpace

## Overview

**Creative North Star: "The Conversation Is the Picture"**

The public site is warm paper: a flat plaster ground (`plaster`) with brown-black ink, like a printed letter rather than a dark tech app. There is no sky gradient, pattern, backdrop or glow. The only imagery is the conversation itself: chat bubbles at near-real size, the bubble-shaped avatars and the logo's two overlapping bubbles. Terracotta marks what is live or yours (the start button, your own messages, your selected choice, focus); the other person's bubbles are warm sand (`#f0e4d7`, hairline `#e2d1c0`), never green. There is no green anywhere in the world: avatars are warm earth tones and the logo's back bubble is a soft ochre-tan. One dark brown band (`.band-ink`) closes long pages: the home page's closing call and the footer.

Structure comes from type scale, alignment and hairlines, not frames. One family, Sofia Sans by the Bulgarian studio Lettersoup, sets the wordmark, headlines (800) and every running word; its default Cyrillic has Bulgarian letter shapes. The page feels alive through small, honest motion: the hero conversation plays out once on load, the safety demo types and stops a phone number when it scrolls into view, and every link and button answers the pointer.

History: the user rejected a lit-windows facade world (too AI), then a dusk-indigo ground, then near-black, then the dark brown ground with amber and rose (2026-11-29, "warm non-AI colours"); they chose this warm paper direction and a serif headline face, then (2026-11-29) found the serif too sharp for a warm app and chose rounded Nunito 700 for headlines, and asked that chat bubbles never be green. Later the same day they found Nunito and Onest "a bit AI-looking" and chose Sofia Sans for everything (it draws Bulgarian, not Russian, Cyrillic forms). The world is set by `data-world="paper"` on the public-site layout; the admin area (`src/app/admin`) has no world attribute and keeps the base Fog, Paper and Lagoon theme.

**Key Characteristics:**
- One flat plaster ground, white-ish paper for things you type into or choose, one dark brown band at the end.
- Two voices: terracotta for you and what is live, warm sand for the other person's bubbles (never green).
- Speech-bubble geometry everywhere: bubbles with one tight tail corner, bubble avatars, the bubble logo.
- Sofia Sans throughout: 800 for headlines (the hero's second sentence in italic, muted), never a sharp serif, never a light weight; 400 to 600 for everything read.
- Motion that shows the product: a conversation that plays out, a filter that stops a number, an identity you can reroll.

## Colors

Warm plaster and brown ink, lit by terracotta, with warm sand for the other person and crimson held back for safety.

### Primary
- **Terracotta** (`terracotta`): the start button, your chat bubbles, the send button, selected cards, focus rings, links, small icons beside reassurances, step numerals. Hover deepens it to **Terracotta Deep**. Text on it is **On-Terracotta** (`#fff8f1`).
- **Terracotta Wash** (`terracotta-wash`): selected chips and cards, calm notices, text selection, the breathing guide.

### Secondary
- **Sand Bubble** (`sand-bubble`) with **Sand Line** (`sand-line`): the other person's bubbles (sand fill, 1px sand-line border, brown-black text) and their typing indicator. The logo's back bubble is ochre-tan (`rgba(160, 114, 44, 0.5)` on light grounds, `rgba(212, 162, 76, 0.7)` on the dark band).

### Tertiary
- **Alarm Crimson** (`alarm-crimson`) on **Alarm Wash**: urgent help, blocked messages, report and end-chat only. It is cooler than terracotta so the two never read as one.
- **Caution Ink** on **Caution Wash**: warnings and suspensions that are not emergencies.
- **Ochre** (`ochre`): rating stars and the volunteer quiz progress only.

### Neutral
- **Plaster** (`plaster`): the page ground and the browser theme colour.
- **Paper White** (`paper-white`): inputs, the composer, choice cards, chips, quiet-button hover.
- **Clay** (`clay`): the role pill and other quiet filled labels.
- **Brown Ink** (`brown-ink`) for text; **Muted Earth** (`muted-earth`) for secondary text, captions and the hero's italic sentence.
- **Hairline** and **Hairline Soft**: rules above columns and steps, input strokes, the header's bottom edge.
- **Band Brown** (`band-brown`) with **Band Terracotta** (`band-terracotta`): the `.band-ink` closing band and footer, which redefine the tokens (cream ink, lighter terracotta with dark text on buttons).

### Named Rules
**The Two Voices Rule.** Terracotta is you or what is live; warm sand is the other person. Never swap them, and never make either one green.

**The Flat Ground Rule.** The ground is one solid colour. No gradients, haze, patterns, grids or glows behind content; the dark band is a solid colour too.

**The Crimson Is for Safety Rule.** Alarm Crimson appears only where safety is at stake.

## Typography

**Font:** Sofia Sans Variable (self-hosted from `@fontsource-variable/sofia-sans`, upright and italic), by Lettersoup in Sofia. Its default Cyrillic uses Bulgarian letter shapes (д, л, ж, к, в…), so Bulgarian reads native; English pages get the same shapes.
**Wordmark:** Sofia Sans 800.
**Sizing:** running text uses `font-size-adjust: ex-height 0.527` on `body`, scaling Sofia Sans's small x-height up to the size the layout was drawn for. Headlines and the wordmark turn it off (`none`) and keep the type scale below.

### Hierarchy
- **Display** (800, clamp 2.6rem to 5.1rem, 1.04, -0.026em): the home hero headline only, one block per sentence; the second sentence is italic in Muted Earth.
- **Headline** (800, 2rem to 2.75rem, 1.1): section headings. All `h1`, `h2`, `.page-title` and `.numeral` in the paper world are Sofia Sans at 800, whatever weight utility they carry.
- **Page Title** (800, clamp 1.75rem to 2.4rem): app screens (talk, waiting, settings, course).
- **Numeral** (800, 2rem, terracotta): step numbers.
- **Title** (600, 1.125rem): option names, safety point titles, `h3`.
- **Lead**, **Body**, **Bubble**, **Label**, **Caption**: text roles (1.125rem lead, 1rem body, 1.0625rem bubbles in the hero, 560 labels, 0.875rem captions).

### Named Rules
**The Display Voice Rule.** Weight 800 is for the wordmark, headlines and numerals only; never a paragraph, button or form text.

**The No Kicker Rule.** Headings stand alone. No uppercase eyebrows or tracked labels above them.

## Layout

Content sits in a centred column of max 72rem (`max-w-6xl`) with a 16px gutter on phones and 24px from 640px. App screens narrow the column: 56rem for choosing how to talk, 36rem for waiting, 42rem for notices and suspended states. The chat page is the one exception: its header spans the full window.

The home hero is a two-column grid from 768px: words (headline, lead, actions) over reassurances on the left, the demo chat on the right at 30rem, widening to 32rem from 1024px, with a 48px column gap. On phones the order is words and actions, then the chat at full width, then the reassurances.

Vertical rhythm is band-based: sections are 64px top and bottom (80px for the volunteer band from 768px), the closing call to action 80px rising to 112px, and the hero top 32px rising to 80px. Inside a band, headline to lead is 12 to 24px and lead to content 32 to 48px. Bubbles stack 14px apart in the demo, 12px between speakers and 4px within a run in the real chat.

Groups of options lay out as three columns from 768px with a 40px gap, each under a hairline; ordered steps as two columns on phones and four from 768px, each under a 2px hairline.

## Elevation & Depth

The system is flat. Depth comes from one tonal step (`plaster` ground to `paper-white` surface) and from inset 1.5px strokes, never from drop shadows at rest. The sticky header uses `plaster` at 85% with a medium backdrop blur so content passes softly beneath it.

### Shadow Vocabulary
- **Pointer lift** (`box-shadow: 0 16px 32px -24px rgba(0, 0, 0, 0.7)`): a choice card under the pointer, together with a 2px lift. It is the only drop shadow in the world.
- **Inset stroke** (`box-shadow: inset 0 0 0 1.5px <hairline>`): quiet buttons, chips, desktop chat actions; 2px terracotta for a selected card.
- **Focus halo** (`box-shadow: 0 0 0 3px <terracotta-wash>`): inputs and the composer on focus, with the border turning terracotta.

### Named Rules
**The Flat at Rest Rule.** Nothing casts a shadow until the pointer is on it. Terracotta is never given a glow.

## Shapes

The form language is the speech bubble. Bubbles are 1.25rem rounded rectangles with one corner pulled tight to 0.4rem on the speaker's side (bottom right for you, bottom left for the other person); runs of messages tighten the joined corners to 0.375rem. Avatars are a filled speech-bubble silhouette in one of ten colours from one warm earth family (terracotta, rust, clay, ochre, bronze, wine; walnut, umber, taupe, espresso), never green, pink, blue or violet; older stored colours are remapped at draw time by `avatarColor()`. Each holds a white nature symbol (sun, leaf, moon, wave and so on). The logo is two overlapping bubbles with a heart in the front one.

Everything you press is a full pill (999px): buttons, chips, chat actions, the role pill, the send button (a 40px circle). Things you fill in are softer rectangles: inputs at 0.8rem, the composer at 1.5rem, the checkbox at 0.45rem. Panels and choice cards are 1.25rem; notices 1rem. Rules are straight hairlines; the only other mark is a 12px by 2px dash used as a list bullet.

## Components

### Buttons
Soft, confident pills; one terracotta action per view.
- **Shape:** full pill (999px), 44px minimum height, 48px for page-level actions.
- **Primary:** Terracotta with On-Terracotta text, label weight 560, 28px side padding at page level, an optional 19px icon before the label. Hover deepens to Terracotta Deep. Disabled in the paper world turns into an outline: transparent with a 1.5px hairline stroke and muted text.
- **Quiet:** transparent with a 1.5px inset hairline stroke and brown-ink text; hover fills with Paper White. Used for the volunteer path, "stop waiting" and every secondary action.
- **Danger:** transparent, crimson text with a crimson inset stroke; hover fills with Alarm Wash.
- **Small:** 36px high, 14px side padding, 0.9rem text (header start, header back-to-chat).
- **Icon:** a 40px round hit area in muted earth that fills with the ground tone on hover.
- **Focus:** a 3px terracotta outline offset 2px on every focusable element.

### Chips
- **Style:** a 36px pill on Paper White with a 1.5px inset hairline stroke, 0.95rem text.
- **State:** pressed chips take Terracotta Wash with an terracotta stroke.

### Cards / Containers
- **Corner Style:** 1.25rem (20px).
- **Background:** Paper White with a soft hairline; a 2px lift and a soft shadow on hover; Terracotta Wash with a 2px inset terracotta stroke when chosen.
- **Shadow Strategy:** flat at rest (see Elevation & Depth).
- **Border:** none at rest.
- **Internal Padding:** 24px.
Cards exist only where a choice is made (the radio cards for how to talk, quiz answers). Where options are links, they are open columns under a hairline with a visible underlined "choose" action and an arrow that moves 4px on hover.

### Inputs / Fields
- **Style:** Paper White fill, 1.5px hairline border, 0.8rem radius, 46px minimum height.
- **Focus:** the border turns terracotta and a 3px Terracotta Wash halo appears; no second outline.
- **Composer:** a 1.5rem-radius field holding an auto-growing textarea and a 40px terracotta send circle; the same focus treatment applies to the whole field.
- **Checkbox:** a 22px rounded square with a 2px hairline border that fills terracotta and draws a cream check.
- **Disabled:** 50% opacity, not-allowed cursor.

### Navigation
A sticky 56px header on translucent plaster with a soft hairline below: the logo mark (30px) and wordmark (Sofia Sans 800, "Space" in terracotta) on the left; the language switch, a small quiet button back to the chat, and the avatar plus handle linking to settings on the right. Signed-out visitors get a small terracotta start button from 640px; on phones the page's own start button carries that job.

### Chat Bubbles (signature)
Your messages are Terracotta with On-Terracotta text on the right; the other person's are Sand Bubble with a 1px Sand Line border on the left. Max width 82% on phones, 72% from 640px, the lesser of 62% and 40rem from 1024px. Timestamps sit inside the last bubble of a run at 0.7rem. The typing indicator is a sand bubble holding three 6px muted dots that pulse in sequence. A role line ("you are talking to ...") sits centred above the conversation as a small Clay pill with a chat icon.

### Notices
Rounded 1rem blocks with 14px by 18px padding and line height 1.5: calm on Terracotta Wash, warning in Caution Ink on Caution Wash, urgent on Alarm Wash with a crimson shield icon.

### Breathing Guide (waiting screen)
A 256px circle (288px from 640px) of Terracotta Wash with a smaller terracotta ring inside, scaling from 72% to 100% and back over 8 seconds; "breathe in" and "breathe out" alternate in terracotta at the centre.

### Motion
The site should feel alive without decoration: everything that moves shows the product or answers the pointer. All of it lives in `globals.css` under "Motion layer".
- **Hero entrance** (`.enter`, `--i` for order): headline sentences, lead, actions and reassurances rise 14px and fade in once, 90ms apart, 760ms on `cubic-bezier(0.16, 1, 0.3, 1)`.
- **Hero conversation** (`.demo-in`, `.demo-typing`, `--at`/`--for` in ms): it plays out once like a real chat: your line (500ms), their typing dots, their answer (1900ms), your line (3000ms), dots, answer (4500ms). Rows keep their space while hidden, so nothing shifts.
- **Safety moment** (`SafetyDemo`): the first time it is 60% on screen, a message types into the composer with a caret, send presses, and the stopped notice settles in while the phone number turns crimson and is struck through. It plays once, with a "play it again" control. The server renders the finished state.
- **Identity reroll** (`IdentityShuffle`): "Show me another" generates a real handle and avatar with the shared generator; the avatar pops in, the refresh icon turns.
- **Pointer layer:** buttons step up 1px and press down on click (`.btn`); link columns lift 2px, their top hairline fills terracotta from the left (`.rule-draw`), the two avatars lean towards each other (`.lean-r`/`.lean-l`) and the action's underline draws in (`.link-draw-target`); footer links draw their underline (`.link-draw`); choice cards lift 2px; avatars bob (`.bob`).
- State changes run 150 to 200ms; live chat messages rise 6px over 260ms (never on reload).
- With reduced motion every animation collapses to its final state, typing dots and the caret are hidden, hover movement stops and the breathing label stays on "breathe in".

## Do's and Don'ts

### Do:
- **Do** keep the ground one solid plaster and raise surfaces only to Paper White; use the dark brown band only to close a page.
- **Do** reserve terracotta for your messages, the primary action, selection and focus; use warm sand for the other person. No green anywhere.
- **Do** let the conversation be the illustration: real bubbles, bubble avatars and the logo, at near-real size and unframed.
- **Do** make motion show the product (a conversation, a stopped number, a new identity) and play it once.
- **Do** set every `h1` and `h2` in Sofia Sans at 800 and everything read in Sofia Sans at 400 to 600.
- **Do** give every action a pill shape and at least a 44px hit area.
- **Do** collapse motion to its final state under reduced motion.

### Don't:
- **Don't** bring back the windows, facade, sodium haze, violet afterglow or sky gradient (rejected as AI-looking).
- **Don't** return to a dark ground for the whole site: dusk indigo, near-black and the dark brown with amber were all replaced (2026-11-29). Dark brown is for the closing band only, and it must stay visibly brown.
- **Don't** use violet, lavender or purple anywhere in the site's own design.
- **Don't** put gradients, patterns, grids or glows behind copy, and never give terracotta a coloured glow.
- **Don't** add looping decorative motion (pulses, floating shapes, marquee). Anything that loops past 5 s needs a pause control.
- **Don't** fade sections in on scroll; the safety demo is the one scroll-triggered moment.
- **Don't** frame the chat in a phone mockup, a window or a card.
- **Don't** use pastel wellness cards, cartoon illustration or anything childish.
- **Don't** use Alarm Crimson for anything but safety.
- **Don't** apply this world to the admin area; it keeps its own base theme.
