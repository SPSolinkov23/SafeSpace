/**
 * Topics a person can help with or needs help with. Users pick from this fixed
 * list (no free text) so tags can never carry identifying details.
 * Add a slug here AND a label under `topics.<slug>` in every messages/*.json.
 */
export const TOPICS = [
  'school_stress',
  'exams',
  'bullying',
  'family',
  'friendships',
  'breakups',
  'loneliness',
  'anxiety',
  'low_mood',
  'self_esteem',
  'body_image',
  'identity',
  'grief',
  'health_worries',
  'work_burnout',
  'studies',
  'money_worries',
  'big_changes',
] as const;

export type Topic = (typeof TOPICS)[number];

export const MAX_TAGS_PER_LIST = 6;

export function isTopic(value: unknown): value is Topic {
  return typeof value === 'string' && (TOPICS as readonly string[]).includes(value);
}
