import { Redis } from 'ioredis';
import { config } from './config';

/** A new connection (BullMQ and the Socket.IO adapter each need their own). */
export function createRedis(name: string): Redis {
  const client = new Redis(config.redisUrl, { maxRetriesPerRequest: null, connectionName: `safespace:${name}` });
  client.on('error', (err) => console.error(`[redis:${name}]`, err.message));
  return client;
}

/** Shared connection for queues, timers and rate limits. */
export const redis = createRedis('main');
