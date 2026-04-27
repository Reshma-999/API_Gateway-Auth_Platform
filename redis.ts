import Redis from 'ioredis';
import { env } from '../config';
import { logger } from './logger';

let client: Redis | null = null;

export function getRedisClient(): Redis {
  if (client) return client;

  client = new Redis(env.REDIS_URL, {
    keyPrefix:      env.REDIS_KEY_PREFIX,
    connectTimeout: env.REDIS_CONNECT_TIMEOUT,
    maxRetriesPerRequest: 3,
    retryStrategy: (times) => Math.min(times * 100, 3000),
    lazyConnect: false,
    enableReadyCheck: true,
  });

  client.on('connect',  () => logger.info('Redis connected'));
  client.on('ready',    () => logger.info('Redis ready'));
  client.on('error',    (e) => logger.error('Redis error', { error: e.message }));
  client.on('close',    () => logger.warn('Redis connection closed'));
  client.on('reconnecting', () => logger.info('Redis reconnecting'));

  return client;
}

export async function closeRedis(): Promise<void> {
  if (client) {
    await client.quit();
    client = null;
  }
}
