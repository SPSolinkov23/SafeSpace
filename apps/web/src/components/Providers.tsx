'use client';

import type { ReactNode } from 'react';
import { SessionProvider } from '@/lib/session';
import { SocketBridge } from '@/lib/socket';

export function Providers({ children }: { children: ReactNode }) {
  return (
    <SessionProvider>
      <SocketBridge />
      {children}
    </SessionProvider>
  );
}
