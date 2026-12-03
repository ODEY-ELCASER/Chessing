import type { Request, RequestHandler } from 'express';
import { Ratelimit } from '@upstash/ratelimit';
import { isTest } from '../config/env.js';
import { AppError } from '../lib/AppError.js';
import { logger } from '../lib/logger.js';
import { getUpstashRedis } from '../lib/redis.js';

type DurationUnit = `${number} ms` | `${number} s` | `${number} m` | `${number} h`;

export interface RateLimitOptions {
  /** Unique prefix for Redis keys, e.g. "api" or "auth" */
  prefix: string;
  /** Maximum requests allowed per window */
  limit: number;
  /** Window duration, e.g. "60 s" or "10 s" */
  window: DurationUnit;
  /** Window duration in ms (used by in-memory fallback when Redis is absent) */
  windowMs: number;
  /** Custom identifier extractor (defaults to req.auth?.userId ?? req.ip) */
  keyGenerator?: (req: Request) => string;
  /** Force in-memory limiter (useful in unit tests) */
  forceMemory?: boolean;
}

class MemorySlidingWindow {
  private readonly hits = new Map<string, number[]>();

  limit(key: string, max: number, windowMs: number): { success: boolean; remaining: number; reset: number } {
    const now = Date.now();
    const recent = (this.hits.get(key) ?? []).filter((ts) => now - ts < windowMs);
    if (recent.length >= max) {
      this.hits.set(key, recent);
      const oldest = recent[0] ?? now;
      return { success: false, remaining: 0, reset: oldest + windowMs };
    }
    recent.push(now);
    this.hits.set(key, recent);
    return { success: true, remaining: Math.max(0, max - recent.length), reset: now + windowMs };
  }
}

export function createRateLimiter(options: RateLimitOptions): RequestHandler {
  const redis = options.forceMemory || isTest ? null : getUpstashRedis();
  const upstashLimiter = redis
    ? new Ratelimit({
        redis,
        limiter: Ratelimit.slidingWindow(options.limit, options.window),
        prefix: `chessing:rl:${options.prefix}`,
        ephemeralCache: new Map(),
        timeout: 1500,
      })
    : null;

  const memoryLimiter = new MemorySlidingWindow();

  return async (req, res, next) => {
    const identifier =
      options.keyGenerator?.(req) ?? req.auth?.userId ?? req.ip ?? 'anonymous';

    try {
      const result = upstashLimiter
        ? await upstashLimiter.limit(identifier)
        : memoryLimiter.limit(identifier, options.limit, options.windowMs);

      res.setHeader('X-RateLimit-Limit', String(options.limit));
      res.setHeader('X-RateLimit-Remaining', String(result.remaining));

      if (!result.success) {
        const retryAfterSec = Math.max(1, Math.ceil((result.reset - Date.now()) / 1000));
        res.setHeader('Retry-After', String(retryAfterSec));
        return next(
          AppError.tooManyRequests('Too many requests, please try again shortly.', {
            retryAfterSec,
          }),
        );
      }

      return next();
    } catch (err) {
      // Fail-open on transient Upstash network errors so gameplay isn't disrupted.
      logger.warn({ err, prefix: options.prefix }, 'Rate limiter check failed; allowing request');
      return next();
    }
  };
}
