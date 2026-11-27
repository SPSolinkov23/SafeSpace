'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import type { MeResponse } from '@liberhack/shared';
import { api, ApiError } from './api';

interface SessionState {
  me: MeResponse | null;
  loading: boolean;
  refresh: () => Promise<MeResponse | null>;
  setMe: (me: MeResponse | null) => void;
}

const SessionContext = createContext<SessionState>({
  me: null,
  loading: true,
  refresh: async () => null,
  setMe: () => {},
});

export function SessionProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<MeResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const next = await api<MeResponse>('/me');
      setMe(next);
      return next;
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) setMe(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const value = useMemo(() => ({ me, loading, refresh, setMe }), [me, loading, refresh]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  return useContext(SessionContext);
}

/** For pages that need an identity: sends newcomers to /start, and fresh identities to /profile first. */
export function useRequireUser(options: { allowIncompleteProfile?: boolean } = {}) {
  const { me, loading } = useSession();
  const router = useRouter();
  const allowIncomplete = options.allowIncompleteProfile ?? false;

  useEffect(() => {
    if (loading) return;
    if (!me) router.replace('/start');
    else if (!allowIncomplete && !me.profile.setupDone) router.replace('/profile');
  }, [loading, me, allowIncomplete, router]);

  return { me, ready: !loading && me !== null && (allowIncomplete || me.profile.setupDone) };
}
