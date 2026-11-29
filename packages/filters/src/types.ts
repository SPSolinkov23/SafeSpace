export type FilterMode = 'normal' | 'strict';

/**
 * What happens when a risk category is detected.
 *  none        – nothing
 *  notify      – deliver, show the recipient a gentle safety reminder, count it
 *                towards the "personal questions" threshold (see thresholds)
 *  flag        – deliver, but snapshot the chat and add it to the moderation queue
 *  block       – do not deliver
 *  block_flag  – do not deliver AND flag the chat for review
 */
export type CategoryAction = 'none' | 'notify' | 'flag' | 'block' | 'block_flag';

export const RISK_CATEGORIES = [
  'askAge',
  'askSchool',
  'askLocation',
  'askAppearance',
  'checkAlone',
  'photoRequest',
  'secrecy',
  'meetInPerson',
  'offPlatform',
  'gifts',
  'sexualExplicit',
  'sexualSuggestive',
  'abuse',
  'profanity',
] as const;
export type RiskCategory = (typeof RISK_CATEGORIES)[number];

export const SOFT_WARNINGS = ['share_name', 'share_location', 'share_school', 'share_work', 'contact_request'] as const;
export type SoftWarning = (typeof SOFT_WARNINGS)[number];

export type PiiType = 'phone' | 'email' | 'url' | 'social' | 'address';

export type BlockCode =
  | 'abuse_blocked'
  | 'sexual_blocked'
  | 'off_platform_blocked'
  | 'meeting_blocked'
  | 'photo_blocked'
  | 'pii_blocked'
  | 'secrecy_blocked'
  | 'profanity_blocked'
  | 'safety_blocked';

export type LanguageId = 'bg' | 'bgLatn' | 'en';

export interface LanguageRules {
  /** Words used to spell out digits / numbers (phone obfuscation). */
  numberWords: Record<string, number>;
  /** Words that repeat the next digit: "double five" -> 55. */
  numberMultipliers?: Record<string, number>;
  /** Words allowed between number words without breaking a phone number ("and", "и"). */
  numberFillers: string[];
  /** Spelled-out "@" ("at", "маймунка"). */
  atWords: string[];
  /** Spelled-out "." ("dot", "точка"). */
  dotWords: string[];
  /** Spelled-out top-level domains ("ком", "бг"). Latin TLDs live in `shared`. */
  tldWords?: string[];
  /** E-mail provider names written in this script ("абв", "джимейл"). */
  emailProviders?: string[];
  /** Apps and sites people use to move a conversation off the platform. Phrase syntax. */
  platforms: string[];
  /** Phrases that, near a platform name, mean "let's move/contact there". Phrase syntax. */
  contactPhrases: string[];
  /** Words after "<platform> is ..." that are NOT a handle ("private", "deleted"). */
  handleStopwords: string[];
  /** Street-address patterns: raw regular expressions (flags "iu"). */
  address: { strong: string[]; weak: string[] };
  /** Warn the sender (they can still send) — phrase syntax. */
  softWarnings: Record<SoftWarning, string[]>;
  /** Risk categories (grooming, off-platform, sexual …) — phrase syntax. */
  categories: Partial<Record<RiskCategory, string[]>>;
  /** Self-harm / danger: show helplines to both people. Phrase syntax. */
  crisis: string[];
}

export interface FilterRules {
  thresholds: {
    /** A run of spelled/spaced digits this long is treated as a phone number. */
    phoneMinDigits: number;
    /** Max characters between a contact phrase and a platform name. */
    contactProximityChars: number;
    strikes: {
      /** Blocked attempts (within the window) before the stronger warning. */
      strongWarningAt: number;
      /** Blocked attempts (within the window) before the account is flagged for review. */
      flagAccountAt: number;
      windowHours: number;
    };
    /** "notify" questions (age, school, location, looks) from one sender in one chat before the chat is flagged. */
    personalQuestionsBeforeFlag: Record<FilterMode, number>;
  };
  actions: Record<RiskCategory, Record<FilterMode, CategoryAction>>;
  shared: {
    /** TLDs that are detected even without a space or "dot" word ("abc.com"). */
    tlds: string[];
    /** TLDs that are also common words ("me", "it"); only count before a "/" ("t.me/x"). */
    ambiguousTlds: string[];
    /** TLDs that are still detected when written with spaces or "dot" ("abc . com"). */
    spacedTlds: string[];
    emailProviders: string[];
    /** Hate-code numbers ("1488"), matched as whole numbers, also with separators between digits. */
    bannedNumbers: string[];
    /** Symbols and emoji that are banned wherever they appear. */
    bannedSymbols: string[];
  };
  languages: Record<LanguageId, LanguageRules>;
}

export interface PiiHit {
  type: PiiType;
  match: string;
}

export interface Analysis {
  pii: PiiHit[];
  categories: RiskCategory[];
  softWarnings: SoftWarning[];
  crisis: boolean;
}

export interface Decision {
  /** deliver = send; confirm = ask the sender first (soft warnings); block = do not send. */
  action: 'deliver' | 'confirm' | 'block';
  blockCode: BlockCode | null;
  /** Categories that require the chat to be flagged for review right now. */
  flagReasons: RiskCategory[];
  /** Counts as an attempt to get around the filters (repeat offenders get flagged). */
  strike: boolean;
  /** Blocked for banned words, numbers, symbols or swearing (counted separately; many lead to a ban). */
  abusive: boolean;
  /** The message asks for personal details: remind the recipient, count towards threshold. */
  personalQuestion: boolean;
  softWarnings: SoftWarning[];
  crisis: boolean;
}

export interface Verdict extends Decision {
  analysis: Analysis;
}
