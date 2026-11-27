import http from 'node:http';
import { config } from './config';
import { pool } from './db';
import { redis } from './redis';
import { migrate } from './migrate';
import { createApp } from './app';
import { createIo } from './realtime/io';
import { runMatcher } from './matching/queue';
import { startScheduler } from './jobs/scheduler';

async function main() {
  await migrate();

  const app = createApp();
  const server = http.createServer(app);
  const io = createIo(server);

  // Periodic matcher pass: widens topic searches after the fallback delay and
  // refreshes waiting-room status. New arrivals also trigger it immediately.
  const matcherTimer = setInterval(() => {
    runMatcher().catch((err) => console.error('[matcher]', err));
  }, 3000);

  const stopScheduler = config.runWorker ? await startScheduler() : async () => {};

  server.listen(config.port, () => {
    console.log(`[server] listening on http://localhost:${config.port} (origins: ${config.webOrigins.join(', ')})`);
  });

  const shutdown = async (signal: string) => {
    console.log(`[server] ${signal} received, shutting down`);
    clearInterval(matcherTimer);
    io.close();
    await stopScheduler().catch(() => {});
    server.close();
    await pool.end().catch(() => {});
    redis.disconnect();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch((err) => {
  console.error('[server] failed to start', err);
  process.exit(1);
});
