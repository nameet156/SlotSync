import { Request, Response, NextFunction } from 'express';
import { redisClient } from '../lib/redis.js';
import { logger } from '../lib/logger.js';

/**
 * Fixed-window rate limiter backed by Redis.
 *
 * Why fixed window over sliding window?
 * Sliding window (sorted-set ZADD approach) is more precise but uses O(N) memory
 * per client where N = requests in the window. Fixed window uses O(1) per client
 * and is sufficient for abuse prevention at this scale. See ADR-006.
 *
 * Why not express-rate-limit?
 * The built-in express-rate-limit package uses in-memory storage by default and
 * requires the rate-limit-redis adapter to persist across multiple instances.
 * Writing a thin middleware directly on ioredis removes one dependency, gives us
 * full control over the key schema, and is trivially readable. See ADR-006.
 *
 * Graceful degradation: if Redis is unavailable (redisClient === null), all requests
 * are allowed through. Rate limiting is a defence-in-depth measure; the system
 * MUST remain functional without it.
 *
 * @param limit   Maximum requests allowed in the window
 * @param windowSeconds  Window size in seconds
 * @param identifier  Key scope: 'ip' | 'user' | 'tenant'
 */
export function rateLimiter(
  limit: number,
  windowSeconds: number,
  identifier: 'ip' | 'user' | 'tenant' = 'ip',
) {
  return async function rateLimitMiddleware(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    if (!redisClient) {
      // Redis unavailable — degrade gracefully, allow request through
      next();
      return;
    }

    try {
      const id =
        identifier === 'user'
          ? req.user?.id ?? req.ip ?? 'anon'
          : identifier === 'tenant'
          ? req.tenantId ?? req.ip ?? 'anon'
          : (req.ip ?? 'anon');

      // Bucket: floor(now / windowMs) gives one key per window period
      const bucket = Math.floor(Date.now() / (windowSeconds * 1000));
      const key = `rl:${req.path}:${id}:${bucket}`;

      // INCR is atomic — the increment and check are serialised by Redis
      const count = await redisClient.incr(key);

      if (count === 1) {
        // First request in this window — set expiry (add 1s buffer)
        await redisClient.expire(key, windowSeconds + 1);
      }

      // Expose standard rate-limit headers
      res.setHeader('X-RateLimit-Limit', limit);
      res.setHeader('X-RateLimit-Remaining', Math.max(0, limit - count));
      res.setHeader(
        'X-RateLimit-Reset',
        Math.ceil((bucket + 1) * windowSeconds),
      );

      if (count > limit) {
        res.status(429).json({
          status: 'error',
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Too many requests. Please slow down.',
        });
        return;
      }

      next();
    } catch (err) {
      // Redis error — degrade gracefully, log and allow through
      logger.warn({ err }, 'Rate limiter Redis error — allowing request through');
      next();
    }
  };
}
