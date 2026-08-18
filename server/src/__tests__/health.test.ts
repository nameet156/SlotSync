import request from 'supertest';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import type { Express } from 'express';

jest.mock('../config/env', () => ({
  env: {
    NODE_ENV: 'test',
    PORT: 3000,
    MONGODB_URI: 'will-be-overridden',
    REDIS_URL: '',
    JWT_ACCESS_SECRET: 'test-secret',
    JWT_REFRESH_SECRET: 'test-refresh-secret',
    JWT_ACCESS_EXPIRY: '15m',
    JWT_REFRESH_EXPIRY: '7d',
    BCRYPT_ROUNDS: 4,
    LOG_LEVEL: 'silent',
    CORS_ORIGIN: '*',
  },
}));

jest.mock('../lib/redis', () => ({
  redisClient: null,
  connectRedis: jest.fn().mockResolvedValue(undefined),
  disconnectRedis: jest.fn().mockResolvedValue(undefined),
}));

// Create a proper pino-compatible mock logger
// pino-http inspects logger internals (e.g., logger[Symbol.for('pino.serializers')])
// so we use the real pino with level 'silent' instead of a manual mock
jest.mock('../lib/logger', () => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const pino = require('pino');
  const silentLogger = pino({ level: 'silent' });
  return {
    logger: silentLogger,
    createChildLogger: (bindings: Record<string, unknown>) => silentLogger.child(bindings),
  };
});

import { createApp } from '../app';

describe('Health Routes', () => {
  let replSet: MongoMemoryReplSet;
  let app: Express;

  beforeAll(async () => {
    replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    const uri = replSet.getUri();

    await mongoose.connect(uri);
    app = createApp();
  }, 30000);

  afterAll(async () => {
    await mongoose.disconnect();
    if (replSet) {
      await replSet.stop();
    }
  }, 30000);

  it('should return 200 and ok status on GET /api/health', async () => {
    const res = await request(app).get('/api/health');

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.mongodb).toBe('connected');
    expect(res.body.environment).toBe('test');
    expect(res.body).toHaveProperty('timestamp');
    expect(res.body).toHaveProperty('uptime');
  });

  it('should return 404 on non-existent route', async () => {
    const res = await request(app).get('/api/nonexistent');

    expect(res.status).toBe(404);
    expect(res.body.status).toBe('error');
    expect(res.body.code).toBe('NOT_FOUND');
    expect(res.body.message).toBe('Route /api/nonexistent not found');
  });
});
