/**
 * Socket.IO: real-time chat, the matching queue and volunteer availability.
 * Every socket is authenticated from the session cookie and joins a private
 * room "user:<id>". Internal ids never leave the server.
 */
import type http from 'node:http';
import { Server, type Socket } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import { MATCH_MODES, type ClientToServerEvents, type ServerToClientEvents } from '@liberhack/shared';
import { config } from '../config';
import { createRedis } from '../redis';
import { USER_COOKIE, parseCookies } from '../lib/cookies';
import { HttpError } from '../lib/http';
import { isAllowedOrigin } from '../auth/middleware';
import { userFromSession } from '../auth/sessions';
import { joinQueue, leaveQueue } from '../matching/queue';
import { sendMessage } from '../chat/messages';
import { loadChatFor } from '../chat/service';
import { setAvailability } from '../volunteers/service';
import { isUserOnline, setIo, userRoom } from './emit';

type AppSocket = Socket<ClientToServerEvents, ServerToClientEvents, Record<string, never>, { userId: string }>;

const TYPING_CACHE_MS = 60_000;
const typingPartners = new Map<string, { partnerId: string | null; at: number }>();

async function partnerFor(chatId: string, userId: string): Promise<string | null> {
  const key = `${chatId}:${userId}`;
  const cached = typingPartners.get(key);
  if (cached && Date.now() - cached.at < TYPING_CACHE_MS) return cached.partnerId;
  const loaded = await loadChatFor(chatId, userId);
  const partnerId = loaded && loaded.chat.status === 'active' ? loaded.partner?.user_id ?? null : null;
  typingPartners.set(key, { partnerId, at: Date.now() });
  return partnerId;
}

function safe<T extends unknown[]>(fn: (...args: T) => Promise<void>) {
  return (...args: T) => {
    fn(...args).catch((err) => console.error('[socket]', err));
  };
}

export function createIo(server: http.Server) {
  const io = new Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, { userId: string }>(server, {
    path: '/socket.io',
    serveClient: false,
    maxHttpBufferSize: 32_000,
    cors: { origin: config.webOrigins, credentials: true },
    // Browsers always send Origin on WebSocket handshakes; refuse foreign sites.
    allowRequest: (req, callback) => callback(null, isAllowedOrigin(req.headers.origin)),
  });

  const pub = createRedis('io-pub');
  const sub = createRedis('io-sub');
  io.adapter(createAdapter(pub, sub));
  setIo(io);

  io.use(async (socket, next) => {
    try {
      const token = parseCookies(socket.handshake.headers.cookie)[USER_COOKIE];
      const user = await userFromSession(token);
      if (!user || user.status === 'banned') return next(new Error('unauthorized'));
      socket.data.userId = user.id;
      next();
    } catch (err) {
      next(err as Error);
    }
  });

  io.on('connection', (socket: AppSocket) => {
    const userId = socket.data.userId;
    socket.join(userRoom(userId));

    socket.on(
      'queue:join',
      safe(async (data, ack) => {
        const user = await userFromSession(parseCookies(socket.handshake.headers.cookie)[USER_COOKIE]);
        if (!user) return ack({ ok: false, error: 'unauthorized' });
        const mode = MATCH_MODES.includes(data?.mode) ? data.mode : 'random';
        ack(await joinQueue(user, mode));
      }),
    );

    socket.on(
      'queue:leave',
      safe(async (ack) => {
        await leaveQueue(userId);
        socket.emit('queue:left');
        ack?.({ ok: true });
      }),
    );

    socket.on(
      'chat:watch',
      safe(async (data, ack) => {
        const loaded = await loadChatFor(String(data?.chatId ?? ''), userId);
        ack({ ok: Boolean(loaded) });
      }),
    );

    socket.on(
      'chat:send',
      safe(async (data, ack) => {
        if (typeof ack !== 'function') return;
        ack(await sendMessage(userId, String(data?.chatId ?? ''), String(data?.text ?? ''), data?.confirm === true));
      }),
    );

    socket.on(
      'chat:typing',
      safe(async (data) => {
        const chatId = String(data?.chatId ?? '');
        const partnerId = await partnerFor(chatId, userId);
        if (partnerId) io.to(userRoom(partnerId)).emit('chat:typing', { chatId });
      }),
    );

    socket.on(
      'volunteer:availability',
      safe(async (data, ack) => {
        try {
          if (data?.available) await leaveQueue(userId);
          ack({ ok: true, state: await setAvailability(userId, data?.available === true) });
        } catch (err) {
          ack({ ok: false, error: err instanceof HttpError ? err.code : 'server_error' });
        }
      }),
    );

    socket.on(
      'disconnect',
      safe(async () => {
        // After a short grace period with no open tab, stop waiting / helping.
        setTimeout(() => {
          (async () => {
            if (await isUserOnline(userId)) return;
            await leaveQueue(userId);
            await setAvailability(userId, false).catch(() => {});
          })().catch((err) => console.error('[socket] disconnect cleanup', err));
        }, config.matching.disconnectGraceMs);
      }),
    );
  });

  return io;
}
