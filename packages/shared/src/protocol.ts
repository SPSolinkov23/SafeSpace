/**
 * Shapes exchanged between the browser and the server (REST + Socket.IO).
 *
 * Privacy rule: internal account ids are never sent to the browser. A person
 * only ever sees the other side's handle, avatar, tags, style, trust signals
 * and (if certified) the Trained Volunteer badge.
 */
import type { ChatKind, ChatRole, MatchMode, ReportReason, SupportStyle } from './constants';
import type { Avatar } from './avatar';
import type { Topic } from './topics';

export type ErrorCode =
  | 'unauthorized'
  | 'forbidden'
  | 'validation'
  | 'rate_limited'
  | 'captcha_failed'
  | 'invalid_credentials'
  | 'invalid_access_key'
  | 'access_key_required'
  | 'account_banned'
  | 'ip_banned'
  | 'account_suspended'
  | 'not_found'
  | 'chat_expired'
  | 'chat_ended'
  | 'already_in_chat'
  | 'already_volunteer'
  | 'application_exists'
  | 'training_incomplete'
  | 'quiz_cooldown'
  | 'not_volunteer'
  | 'volunteer_banned'
  | 'volunteer_strike_wait'
  | 'totp_required'
  | 'server_error';

export interface ApiError {
  error: ErrorCode;
  /** Optional extra data, e.g. seconds to wait. Never a user-facing sentence. */
  details?: Record<string, unknown>;
}

export interface PublicProfile {
  handle: string;
  avatar: Avatar;
  canHelp: Topic[];
  needsHelp: Topic[];
  style: SupportStyle;
  helpedCount: number;
  ratingAverage: number | null;
  ratingCount: number;
  isTrainedVolunteer: boolean;
}

export type VolunteerStatus = 'probation' | 'active' | 'suspended' | 'revoked';

export interface VolunteerState {
  status: VolunteerStatus;
  probationRemaining: number;
  /** Average of the ratings received as the volunteer (1–5); null until there are minRatings of them. */
  ratingAverage: number | null;
  ratingCount: number;
  /** The automatic-downgrade rule: after minRatings ratings, an average below minAverageRating removes the badge. */
  minRatings: number;
  minAverageRating: number;
  /** Times the badge has been removed. At maxStrikes, volunteering ends for good. */
  strikes: number;
  maxStrikes: number;
  /** Out of the volunteer programme for good (maxStrikes reached). */
  banned: boolean;
  /** While the badge is removed: when the retake quiz opens (null = open now, or nothing to retake). */
  reapplyAt: string | null;
  /** While the badge is removed: the quiz that gets it back. */
  retakeQuiz: Exclude<QuizSet, 'standard'> | null;
}

/** The course quiz for new applicants, a different one after a first strike, a harder one after a second. */
export type QuizSet = 'standard' | 'retake' | 'hard';

export type ApplicationStatus = 'training' | 'awaiting_review' | 'approved' | 'rejected';

export interface ApplicationState {
  status: ApplicationStatus;
  /** Short code the applicant quotes when arranging the identity check. */
  reference: string;
  modulesCompleted: string[];
  quizAttempts: number;
  quizBestScore: number | null;
  quizPassed: boolean;
  retryAvailableAt: string | null;
  /** Which quiz this application takes. */
  quiz: QuizSet;
}

export type NoticeKind = 'warning' | 'suspension' | 'ban' | 'volunteer_suspended' | 'volunteer_revoked' | 'volunteer_revoked_rating' | 'volunteer_approved' | 'volunteer_rejected' | 'volunteer_strike' | 'volunteer_banned' | 'volunteer_reinstated';

export interface Notice {
  id: string;
  kind: NoticeKind;
  until: string | null;
  createdAt: string;
}

export interface MeResponse {
  account: {
    status: 'active' | 'suspended' | 'banned';
    suspendedUntil: string | null;
    createdAt: string;
    /** An access key exists, so this identity can be restored on another device. */
    hasAccessKey: boolean;
  };
  profile: PublicProfile & { setupDone: boolean };
  volunteer: VolunteerState | null;
  application: ApplicationState | null;
  notices: Notice[];
  activeChatId: string | null;
}

export interface ChatMessage {
  id: string;
  mine: boolean;
  text: string;
  at: string;
}

export type ChatEndReason = 'left' | 'blocked' | 'moderation' | 'account_deleted' | 'expired';

export interface ChatState {
  id: string;
  /** support = one person shares, the other listens; mutual = both share and listen. */
  kind: ChatKind;
  myRole: ChatRole;
  partnerRole: ChatRole;
  status: 'active' | 'ended';
  endReason: ChatEndReason | null;
  iLeft: boolean;
  partnerLeft: boolean;
  /** null when the other person deleted their account. */
  partner: PublicProfile | null;
  messages: ChatMessage[];
  createdAt: string;
  expiresAt: string;
  expiryWarning: boolean;
  /** A crisis message was detected in this chat: keep showing the helpline banner. */
  crisisRole: 'self' | 'partner' | null;
  iAmVolunteer: boolean;
  partnerIsVolunteer: boolean;
  /** Volunteer chats may be reviewed by moderators (probation / quality). */
  mayBeReviewed: boolean;
  canRate: boolean;
  alreadyReported: boolean;
}

/* ------------------------------------------------------------------ socket */

export type SafetyBlockCode =
  | 'abuse_blocked'
  | 'pii_blocked'
  | 'off_platform_blocked'
  | 'meeting_blocked'
  | 'photo_blocked'
  | 'secrecy_blocked'
  | 'profanity_blocked'
  | 'sexual_blocked'
  | 'safety_blocked';

export type SoftWarningCode = 'share_name' | 'share_location' | 'share_school' | 'share_work' | 'contact_request';

export type SendResult =
  | { ok: true; message: ChatMessage }
  | {
      ok: false;
      error: SafetyBlockCode;
      /** 'strong' after repeated attempts; 'flagged' once the account was sent for review. */
      strikeLevel: 'normal' | 'strong' | 'flagged';
    }
  | { ok: false; error: 'needs_confirm'; warnings: SoftWarningCode[] }
  | { ok: false; error: 'rate_limited' | 'too_long' | 'empty' | 'chat_ended' | 'not_found' | 'suspended' };

export interface QueueStatus {
  mode: MatchMode;
  waitingSince: string;
  /** How many people are waiting in the mode that matches yours (0 = you're next for the first who arrives). */
  partnersWaiting: number;
}

export type QueueJoinResult =
  | { ok: true; status: QueueStatus }
  | { ok: false; error: 'already_in_chat' | 'suspended' | 'unauthorized' | 'invalid_mode'; chatId?: string };

export interface SafetyEvent {
  chatId: string;
  kind: 'crisis' | 'personal_question';
  /** 'self' = the person who wrote it; 'partner' = the other person. */
  audience: 'self' | 'partner';
}

export interface ServerToClientEvents {
  'queue:status': (status: QueueStatus) => void;
  'queue:left': () => void;
  'match:found': (data: { chatId: string }) => void;
  'chat:message': (data: { chatId: string; message: ChatMessage }) => void;
  'chat:typing': (data: { chatId: string }) => void;
  'chat:ended': (data: { chatId: string; reason: ChatEndReason; byMe: boolean }) => void;
  'chat:expiry_warning': (data: { chatId: string; expiresAt: string }) => void;
  'chat:expiry_reset': (data: { chatId: string; expiresAt: string }) => void;
  'chat:deleted': (data: { chatId: string }) => void;
  'chat:safety': (data: SafetyEvent) => void;
  'volunteer:state': (state: VolunteerState) => void;
  'account:notice': (notice: Notice) => void;
}

export interface ClientToServerEvents {
  'queue:join': (data: { mode: MatchMode }, ack: (res: QueueJoinResult) => void) => void;
  'queue:leave': (ack?: (res: { ok: true }) => void) => void;
  'chat:watch': (data: { chatId: string }, ack: (res: { ok: boolean }) => void) => void;
  'chat:send': (
    data: { chatId: string; text: string; confirm?: boolean },
    ack: (res: SendResult) => void,
  ) => void;
  'chat:typing': (data: { chatId: string }) => void;
}

export interface ReportRequest {
  reason: ReportReason;
  note?: string;
  block?: boolean;
}
