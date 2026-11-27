import type { ReactNode } from 'react';
import type { Metadata } from 'next';
import { AdminShell } from './AdminShell';

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function AdminLayout({ children }: { children: ReactNode }) {
  return <AdminShell>{children}</AdminShell>;
}
