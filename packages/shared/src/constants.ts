/**
 * Values shared by the server and the web app. Labels for every value live in
 * the web app's translation files (apps/web/messages/*.json), never here.
 */

/** "just listen" or "give me advice". */
export const SUPPORT_STYLES = ['listen', 'advice'] as const;
export type SupportStyle = (typeof SUPPORT_STYLES)[number];

/**
 * How someone wants to talk. Every chat is strictly one-on-one:
 *   talk   – "I need to be heard"        ↔ matched with someone who chose `listen`
 *   listen – "I want to listen to someone" ↔ matched with someone who chose `talk`
 *   mutual – "Free conversation"          ↔ matched with someone else who chose `mutual`
 */
export const MATCH_MODES = ['talk', 'listen', 'mutual'] as const;
export type MatchMode = (typeof MATCH_MODES)[number];

/** A chat is either support (one talker + one listener) or mutual (two mutual). */
export type ChatKind = 'support' | 'mutual';

/** What each of the two people does in a chat. */
export type ChatRole = 'talker' | 'listener' | 'mutual';

export const ROLE_FOR_MODE: Record<MatchMode, ChatRole> = { talk: 'talker', listen: 'listener', mutual: 'mutual' };

/** Which mode a person must have chosen to be matched with `mode`. */
export const PARTNER_MODE: Record<MatchMode, MatchMode> = { talk: 'listen', listen: 'talk', mutual: 'mutual' };

export const LOCALES = ['bg', 'en'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'bg';

export const REPORT_REASONS = [
  'harassment',
  'sexual_content',
  'personal_info',
  'threats',
  'off_platform',
  'volunteer_conduct',
  'spam',
  'other',
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export const REPORT_NOTE_MAX = 500;
