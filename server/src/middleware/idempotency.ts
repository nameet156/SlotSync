import { Request, Response, NextFunction } from 'express';
import { redisClient } from '../lib/redis.js';
import { logger } from '../lib/logger.js';

const IDEMPOTENCY_TTL_SECONDS = 86400; // 24 hours
const KEY_PREFIX = 'idempotency';
const IN_FLIGHT_VALUE = '__in_flight__';

interface CachedResponse {
  status: number;
  body: unknown;
}

/**
 * Idempotency key middleware for POST /api/bookings.
 *
 * How it works:
 *  1. Client sends `X-Idempotency-Key: <uuid>` header
 *  2. If no header: skip (idempotency is opt-in)
 *  3. Check Redis for `idempotency:{tenantId}:{key}`
 *     - Not found: set "in-flight" marker, process request, cache response
 *     - Found (in-flight): return 409 "Request already in progress"
 *     - Found (completed): return the cached response as-is
 *
 * The in-flight marker prevents two concurrent requests with the same key from
 * both being processed. SET NX is atomic so exactly one wins.
 *
 * Graceful degradation: if Redis is unavailable, idempotency is skipped.
 * The DB-level unique index still prevents double-booking, so correctness is
 * maintained even without idempotency caching.
 *
 * See ADR-006 for design rationale.
 */
export function idempotency() {
  return async function idempotencyMiddleware(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    const idempotencyKey = req.headers['x-idempotency-key'] as string | undefined;

    // Idempotency is opt-in — no header means pass through
    if (!idempotencyKey || !redisClient) {
      next();
      return;
    }

    const tenantId = req.tenantId ?? 'global';
    const redisKey = `${KEY_PREFIX}:${tenantId}:${idempotencyKey}`;

    try {
      // Atomic SET NX — only succeeds if key doesn't exist
      const setResult = await redisClient.set(
        redisKey,
        IN_FLIGHT_VALUE,
        'EX',
        IDEMPOTENCY_TTL_SECONDS,
        'NX',
      );

      if (setResult === null) {
        // Key already exists — either in-flight or completed
        const existing = await redisClient.get(redisKey);

        if (existing === IN_FLIGHT_VALUE) {
          // Another request with this key is currently being processed
          res.status(409).json({
            status: 'error',
            code: 'IDEMPOTENCY_CONFLICT',
            message:
              'A request with this idempotency key is already being processed. Please wait and retry.',
          });
          return;
        }

        if (existing) {
          // Completed previously — replay the cached response
          const cached: CachedResponse = JSON.parse(existing);
          logger.info({ idempotencyKey, tenantId }, 'Idempotency cache hit — replaying response');
          res.status(cached.status).json(cached.body);
          return;
        }
      }

      // Intercept res.json to cache the response before sending
      const originalJson = res.json.bind(res);
      res.json = function (body: unknown) {
        // Cache the response (fire-and-forget — don't block the response)
        redisClient!
          .set(
            redisKey,
            JSON.stringify({ status: res.statusCode, body }),
            'EX',
            IDEMPOTENCY_TTL_SECONDS,
          )
          .catch((err: unknown) =>
            logger.warn({ err, idempotencyKey }, 'Failed to cache idempotency response'),
          );
        return originalJson(body);
      };

      next();
    } catch (err) {
      logger.warn({ err }, 'Idempotency middleware Redis error — skipping idempotency check');
      next();
    }
  };
}
