/**
 * Values shared by the server and the web app. Labels for every value live in
 * the web app's translation files (apps/web/messages/*.json), never here.
 */

/** Chosen once at signup. Only an admin can change it afterwards. */
export const AGE_BRACKETS = ['under18', 'adult'] as const;
export type AgeBracket = (typeof AGE_BRACKETS)[number];

/** "just listen" or "give me advice". */
export const SUPPORT_STYLES = ['listen', 'advice'] as const;
export type SupportStyle = (typeof SUPPORT_STYLES)[number];

export const MATCH_MODES = ['random', 'topic', 'volunteer'] as const;
export type MatchMode = (typeof MATCH_MODES)[number];

export const LOCALES = ['bg', 'en'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'bg';

export const REPORT_REASONS = [
  'harassment',
  'sexual_content',
  'personal_info',
  'threats',
  'off_platform',
  'age_concern',
  'volunteer_conduct',
  'spam',
  'other',
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export const REPORT_NOTE_MAX = 500;
