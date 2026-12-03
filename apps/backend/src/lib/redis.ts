import { Redis as UpstashRedis } from '@upstash/redis';
import { Redis as IoRedis } from 'ioredis';
import { env } from '../config/env.js';
import { logger } from './logger.js';

let upstashClient: UpstashRedis | null = null;
let sharedIoRedisClient: IoRedis | null = null;

/**
 * Returns the serverless HTTP-based `@upstash/redis` client when
 * `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are configured.
 */
export function getUpstashRedis(): UpstashRedis | null {
  if (!env.UPSTASH_REDIS_REST_URL || !env.UPSTASH_REDIS_REST_TOKEN) {
    return null;
  }
  if (!upstashClient) {
    upstashClient = new UpstashRedis({
      url: env.UPSTASH_REDIS_REST_URL,
      token: env.UPSTASH_REDIS_REST_TOKEN,
    });
  }
  return upstashClient;
}

export const redis = getUpstashRedis();

/**
 * Creates a configured ioredis TCP client for Upstash Redis (`rediss://` TLS),
 * used by the Socket.IO Redis pub/sub adapter.
 */
export function createRedisClient(label = 'redis'): IoRedis | null {
  if (!env.UPSTASH_REDIS_URL) return null;

  const client = new IoRedis(env.UPSTASH_REDIS_URL, {
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
    lazyConnect: false,
  });

  client.on('connect', () => {
    logger.info({ label }, 'Connected to Upstash Redis');
  });

  client.on('error', (err) => {
    logger.error({ err, label }, 'Redis connection error');
  });

  return client;
}

export function getRedisClient(): IoRedis | null {
  if (!env.UPSTASH_REDIS_URL) return null;
  if (!sharedIoRedisClient) {
    sharedIoRedisClient = createRedisClient('shared');
  }
  return sharedIoRedisClient;
}

export async function closeRedisClient(): Promise<void> {
  if (sharedIoRedisClient) {
    await sharedIoRedisClient.quit();
    sharedIoRedisClient = null;
  }
}
