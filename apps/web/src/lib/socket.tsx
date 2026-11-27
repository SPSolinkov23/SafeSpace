'use client';

import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { io, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '@safespace/shared';
import { useSession } from './session';

export type AppSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

let socket: AppSocket | null = null;

export function getSocket(): AppSocket {
  if (!socket) {
    socket = io(process.env.NEXT_PUBLIC_SOCKET_URL || undefined, {
      withCredentials: true,
      autoConnect: false,
      transports: ['websocket', 'polling'],
    });
  }
  return socket;
}

/** Connects the socket while signed in and handles app-wide events. */
export function SocketBridge() {
  const { me, refresh } = useSession();
  const router = useRouter();
  const signedIn = me !== null;
  const handle = me?.profile.handle;
  const lastHandle = useRef<string | undefined>(undefined);

  useEffect(() => {
    const s = getSocket();
    if (!signedIn) {
      s.disconnect();
      lastHandle.current = undefined;
      return;
    }
    // A different account (or a fresh login) needs a fresh, authenticated handshake.
    if (lastHandle.current !== undefined && lastHandle.current !== handle) s.disconnect();
    lastHandle.current = handle;
    if (!s.connected) s.connect();
  }, [signedIn, handle]);

  useEffect(() => {
    const s = getSocket();
    const onMatch = ({ chatId }: { chatId: string }) => router.push(`/chat/${chatId}`);
    const onNotice = () => void refresh();
    const onVolunteer = () => void refresh();
    s.on('match:found', onMatch);
    s.on('account:notice', onNotice);
    s.on('volunteer:state', onVolunteer);
    return () => {
      s.off('match:found', onMatch);
      s.off('account:notice', onNotice);
      s.off('volunteer:state', onVolunteer);
    };
  }, [router, refresh]);

  return null;
}
