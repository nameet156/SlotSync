/**
 * rateLimiter.test.ts
 *
 * Tests the rate limiter middleware in isolation using a mock Redis client.
 * We don't spin up a real Redis or MongoMemoryServer here — this is a pure
 * middleware unit test.
 */

// Mock env BEFORE any imports (Jest hoisting)
jest.mock('../config/env', () => ({
  env: {
    NODE_ENV: 'test', PORT: 3000, MONGODB_URI: 'mock', REDIS_URL: 'redis://localhost',
    JWT_ACCESS_SECRET: 'test-access-secret-32chars-minimum',
    JWT_REFRESH_SECRET: 'test-refresh-secret-32chars-minimum',
    JWT_ACCESS_EXPIRY: '15m', JWT_REFRESH_EXPIRY: '7d',
    BCRYPT_ROUNDS: 4, LOG_LEVEL: 'silent', CORS_ORIGIN: '*',
    EMAIL_FROM: 'test@test.com',
  },
}));

jest.mock('../lib/logger', () => {
  const pino = require('pino');
  const silent = pino({ level: 'silent' });
  return { logger: silent, createChildLogger: (b: Record<string, unknown>) => silent.child(b) };
});

// Controlled mock Redis — we track incr call count to simulate window exhaustion
let incrCount = 0;
let incrResponse = 1; // default: first request in window

jest.mock('../lib/redis', () => ({
  get redisClient() {
    return {
      incr: jest.fn().mockImplementation(() => Promise.resolve(incrResponse++)),
      expire: jest.fn().mockResolvedValue(1),
      get: jest.fn().mockResolvedValue(null),
      set: jest.fn().mockResolvedValue('OK'),
    };
  },
}));

import { Request, Response, NextFunction } from 'express';
import { rateLimiter } from '../middleware/rateLimiter';

function mockReq(overrides: Partial<Request> = {}): Request {
  return {
    ip: '127.0.0.1',
    path: '/api/bookings',
    headers: {},
    ...overrides,
  } as unknown as Request;
}

function mockRes(): { res: Response; statusCode: number | null; body: unknown | null } {
  const ctx = { statusCode: null as number | null, body: null as unknown | null };
  const res = {
    setHeader: jest.fn(),
    status: jest.fn().mockImplementation((code: number) => {
      ctx.statusCode = code;
      return res;
    }),
    json: jest.fn().mockImplementation((body: unknown) => {
      ctx.body = body;
      return res;
    }),
  } as unknown as Response;
  return { res, ...ctx };
}

describe('rateLimiter middleware', () => {
  beforeEach(() => {
    incrResponse = 1;
    incrCount = 0;
  });

  it('allows requests within the limit', async () => {
    const middleware = rateLimiter(10, 60, 'ip');
    const next = jest.fn();
    const { res } = mockRes();

    incrResponse = 5; // under limit of 10
    await middleware(mockReq(), res, next);

    expect(next).toHaveBeenCalled();
    expect(res.status).not.toHaveBeenCalledWith(429);
  });

  it('returns 429 when limit is exceeded', async () => {
    const middleware = rateLimiter(5, 60, 'ip');
    const next = jest.fn();
    const { res, statusCode } = mockRes();

    incrResponse = 6; // over limit of 5
    await middleware(mockReq(), res, next);

    expect(next).not.toHaveBeenCalled();
    // statusCode is set via res.status(429) — check mock was called with 429
    expect(res.status).toHaveBeenCalledWith(429);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'RATE_LIMIT_EXCEEDED' }),
    );
  });

  it('allows through when redisClient is null (graceful degradation)', async () => {
    // Temporarily patch redis mock to return null
    const redisMock = require('../lib/redis');
    const originalDescriptor = Object.getOwnPropertyDescriptor(redisMock, 'redisClient');

    Object.defineProperty(redisMock, 'redisClient', {
      get: () => null,
      configurable: true,
    });

    const middleware = rateLimiter(1, 60, 'ip');
    const next = jest.fn();
    const { res } = mockRes();

    await middleware(mockReq(), res, next);
    expect(next).toHaveBeenCalled();

    // Restore
    if (originalDescriptor) {
      Object.defineProperty(redisMock, 'redisClient', originalDescriptor);
    }
  });

  it('sets X-RateLimit-* response headers', async () => {
    const middleware = rateLimiter(10, 60, 'ip');
    const next = jest.fn();
    const { res } = mockRes();

    incrResponse = 3;
    await middleware(mockReq(), res, next);

    expect(res.setHeader).toHaveBeenCalledWith('X-RateLimit-Limit', 10);
    expect(res.setHeader).toHaveBeenCalledWith('X-RateLimit-Remaining', expect.any(Number));
    expect(res.setHeader).toHaveBeenCalledWith('X-RateLimit-Reset', expect.any(Number));
  });
});
