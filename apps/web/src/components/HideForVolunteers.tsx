'use client';

import type { ReactNode } from 'react';
import { useSession } from '@/lib/session';

/**
 * Hides invitations to the volunteer course from people who already have a
 * volunteer record (same rule as Settings). Server-rendered pages can wrap
 * their markup in it; everyone else keeps seeing the children.
 */
export function HideForVolunteers({ children }: { children: ReactNode }) {
  const { me } = useSession();
  return me?.volunteer ? null : <>{children}</>;
}
