/**
 * Thin indirection so services can push events without importing the
 * Socket.IO server (avoids import cycles; works across instances because the
 * server uses the Redis adapter).
 */
import type { Server } from 'socket.io';
import type { ClientToServerEvents, ServerToClientEvents } from '@safespace/shared';

type IO = Server<ClientToServerEvents, ServerToClientEvents>;
let io: IO | null = null;

export function setIo(server: IO): void {
  io = server;
}

export function userRoom(userId: string): string {
  return `user:${userId}`;
}

export function emitToUser<E extends keyof ServerToClientEvents>(
  userId: string,
  event: E,
  ...args: Parameters<ServerToClientEvents[E]>
): void {
  if (!io) return;
  (io.to(userRoom(userId)).emit as (ev: E, ...a: Parameters<ServerToClientEvents[E]>) => boolean)(event, ...args);
}

export async function disconnectUser(userId: string): Promise<void> {
  if (!io) return;
  io.in(userRoom(userId)).disconnectSockets(true);
}

export async function isUserOnline(userId: string): Promise<boolean> {
  if (!io) return false;
  const sockets = await io.in(userRoom(userId)).fetchSockets();
  return sockets.length > 0;
}
