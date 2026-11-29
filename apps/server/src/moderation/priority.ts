/**
 * Moderation queue ordering (pure, unit-tested).
 */
export type CaseKind = 'chat' | 'probation';

/** Higher = more urgent. Reports against volunteers first. */
const REASON_WEIGHT: Record<string, number> = {
  'auto.sexualExplicit': 95,
  'auto.secrecy': 90,
  'auto.meetInPerson': 90,
  'auto.photoRequest': 90,
  'auto.checkAlone': 85,
  'auto.reportThreshold': 80,
  // Already banned with the IP: a record to check, not an emergency.
  'auto.reportBan': 75,
  'auto.abuseBan': 75,
  'auto.abuseRepeated': 70,
  'auto.offPlatform': 70,
  'auto.gifts': 70,
  'auto.personalQuestions': 65,
  'auto.sexualSuggestive': 60,
  'auto.piiRepeated': 50,
  'report.threats': 85,
  'report.sexual_content': 85,
  'report.age_concern': 80,
  'report.off_platform': 70,
  'report.personal_info': 65,
  'report.volunteer_conduct': 65,
  'report.harassment': 60,
  'report.other': 40,
  'report.spam': 30,
  'probation.review': 5,
};

export function computePriority(input: {
  kind: CaseKind;
  againstVolunteer: boolean;
  reasons: string[];
  eventCount: number;
}): number {
  if (input.kind === 'probation') return 5;
  const base = Math.max(0, ...input.reasons.map((r) => REASON_WEIGHT[r] ?? (r.startsWith('report.') ? 50 : 40)));
  return (input.againstVolunteer ? 500 : 0) + base + Math.min(input.eventCount, 10) * 5;
}
