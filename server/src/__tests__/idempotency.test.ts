/**
 * idempotency.test.ts
 *
 * Tests the idempotency middleware in isolation using a mock Redis client.
 */

let mockGetResult: string | null = null;
let mockSetResult: string | null = 'OK';

jest.mock('../config/env', () => ({
  env: {
    NODE_ENV: 'test', PORT: 3000, MONGODB_URI: 'mock', REDIS_URL: 'redis://localhost',
    JWT_ACCESS_SECRET: 'test', JWT_REFRESH_SECRET: 'test',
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

jest.mock('../lib/redis', () => ({
  get redisClient() {
    return {
      set: jest.fn().mockImplementation(() => Promise.resolve(mockSetResult)),
      get: jest.fn().mockImplementation(() => Promise.resolve(mockGetResult)),
    };
  },
}));

import { Request, Response, NextFunction } from 'express';
import { idempotency } from '../middleware/idempotency';

function mockReq(overrides: Partial<Request> = {}): Request {
  return {
    headers: {},
    tenantId: 'test-tenant',
    ...overrides,
  } as unknown as Request;
}

function mockRes(): { res: Response; statusCode: number | null; body: unknown | null } {
  const ctx = { statusCode: null as number | null, body: null as unknown | null };
  const res = {
    statusCode: 200,
    status: jest.fn().mockImplementation((code: number) => {
      ctx.statusCode = code;
      res.statusCode = code; // update property too
      return res;
    }),
    json: jest.fn().mockImplementation((body: unknown) => {
      ctx.body = body;
      return res;
    }),
  } as unknown as Response;
  return { res, ...ctx };
}

describe('idempotency middleware', () => {
  beforeEach(() => {
    mockGetResult = null;
    mockSetResult = 'OK'; // OK means NX succeeded (key did not exist)
  });

  it('passes through if no X-Idempotency-Key header is present', async () => {
    const middleware = idempotency();
    const next = jest.fn();
    const { res } = mockRes();

    await middleware(mockReq(), res, next);

    expect(next).toHaveBeenCalled();
  });

  it('proceeds and intercepts res.json on first request (successful SET NX)', async () => {
    const middleware = idempotency();
    const next = jest.fn();
    const { res, body } = mockRes();

    const req = mockReq({ headers: { 'x-idempotency-key': 'test-123' } });
    await middleware(req, res, next);

    expect(next).toHaveBeenCalled();

    // Now simulate the controller sending a response
    res.json({ success: true });

    // The original json should be called (which sets body in our mock context)
    // We check `body` rather than `expect(res.json)` because the middleware
    // reassigned res.json to a new function (not a mock).
    expect(body).toEqual({ success: true });
  });

  it('returns 409 if key exists and is in-flight', async () => {
    mockSetResult = null; // NX failed
    mockGetResult = '__in_flight__'; // GET returned in-flight marker

    const middleware = idempotency();
    const next = jest.fn();
    const { res } = mockRes();

    const req = mockReq({ headers: { 'x-idempotency-key': 'test-in-flight' } });
    await middleware(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(409);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'IDEMPOTENCY_CONFLICT' })
    );
  });

  it('replays cached response if key exists and is completed', async () => {
    mockSetResult = null; // NX failed
    mockGetResult = JSON.stringify({ status: 201, body: { data: 'cached-data' } }); // GET returned cached res

    const middleware = idempotency();
    const next = jest.fn();
    const { res } = mockRes();

    const req = mockReq({ headers: { 'x-idempotency-key': 'test-cached' } });
    await middleware(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(201);
    expect(res.json).toHaveBeenCalledWith({ data: 'cached-data' });
  });

  it('gracefully degrades (passes through) if redisClient is null', async () => {
    const redisMock = require('../lib/redis');
    const originalDescriptor = Object.getOwnPropertyDescriptor(redisMock, 'redisClient');
    Object.defineProperty(redisMock, 'redisClient', { get: () => null, configurable: true });

    const middleware = idempotency();
    const next = jest.fn();
    const { res } = mockRes();

    const req = mockReq({ headers: { 'x-idempotency-key': 'test-fail' } });
    await middleware(req, res, next);

    expect(next).toHaveBeenCalled();

    if (originalDescriptor) Object.defineProperty(redisMock, 'redisClient', originalDescriptor);
  });
});
