import { isAvatarShape, isTopic, type PublicProfile, type SupportStyle, type Topic } from '@safespace/shared';
import { one, type Db } from '../db';

export interface ProfileRow {
  handle: string;
  avatar_color: string;
  avatar_shape: string;
  can_help: string[];
  needs_help: string[];
  style: SupportStyle;
  setup_done: boolean;
  helped_count: number;
  rating_sum: number;
  rating_count: number;
  volunteer_status: string | null;
}

export const PROFILE_SELECT = `
  p.handle, p.avatar_color, p.avatar_shape, p.can_help, p.needs_help, p.style, p.setup_done,
  p.helped_count, p.rating_sum, p.rating_count, v.status AS volunteer_status`;

export const PROFILE_JOIN = `profiles p LEFT JOIN volunteers v ON v.user_id = p.user_id`;

export function hasBadge(volunteerStatus: string | null | undefined): boolean {
  return volunteerStatus === 'probation' || volunteerStatus === 'active';
}

/** The only things another person ever learns about you. */
export function toPublicProfile(row: ProfileRow): PublicProfile {
  return {
    handle: row.handle,
    avatar: { color: row.avatar_color, shape: isAvatarShape(row.avatar_shape) ? row.avatar_shape : 'circle' },
    canHelp: row.can_help.filter(isTopic) as Topic[],
    needsHelp: row.needs_help.filter(isTopic) as Topic[],
    style: row.style,
    helpedCount: row.helped_count,
    ratingAverage: row.rating_count > 0 ? Math.round((row.rating_sum / row.rating_count) * 10) / 10 : null,
    ratingCount: row.rating_count,
    isTrainedVolunteer: hasBadge(row.volunteer_status),
  };
}

export async function getPublicProfile(userId: string, db?: Db): Promise<PublicProfile | null> {
  const row = await one<ProfileRow>(`SELECT ${PROFILE_SELECT} FROM ${PROFILE_JOIN} WHERE p.user_id = $1`, [userId], db);
  return row ? toPublicProfile(row) : null;
}
