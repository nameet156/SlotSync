import request from 'supertest';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import type { Express } from 'express';

// ─── Mocks (must be before any imports that trigger env loading) ───────────────

jest.mock('../config/env', () => ({
  env: {
    NODE_ENV: 'test',
    PORT: 3000,
    MONGODB_URI: 'will-be-overridden',
    REDIS_URL: '',
    JWT_ACCESS_SECRET: 'test-access-secret-32chars-minimum',
    JWT_REFRESH_SECRET: 'test-refresh-secret-32chars-minimum',
    JWT_ACCESS_EXPIRY: '15m',
    JWT_REFRESH_EXPIRY: '7d',
    BCRYPT_ROUNDS: 4, // low rounds for fast tests
    LOG_LEVEL: 'silent',
    CORS_ORIGIN: '*',
  },
}));

jest.mock('../lib/redis', () => ({
  redisClient: null,
  connectRedis: jest.fn().mockResolvedValue(undefined),
  disconnectRedis: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../lib/logger', () => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const pino = require('pino');
  const silent = pino({ level: 'silent' });
  return {
    logger: silent,
    createChildLogger: (b: Record<string, unknown>) => silent.child(b),
  };
});

// ─── Imports (after mocks) ────────────────────────────────────────────────────

import { createApp } from '../app';

// ─── Test Setup ───────────────────────────────────────────────────────────────

describe('Auth Routes', () => {
  let replSet: MongoMemoryReplSet;
  let app: Express;

  const tenantPayload = {
    name: 'Test Salon',
    slug: 'test-salon',
    timezone: 'America/New_York',
    plan: 'free',
    owner: {
      email: 'owner@test-salon.com',
      password: 'securePassword123',
      firstName: 'Jane',
      lastName: 'Doe',
    },
  };

  const customerPayload = {
    email: 'customer@example.com',
    password: 'customerPass123',
    firstName: 'John',
    lastName: 'Smith',
    tenantSlug: 'test-salon',
    role: 'customer',
  };

  beforeAll(async () => {
    replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    const uri = replSet.getUri();
    await mongoose.connect(uri);
    app = createApp();
  }, 30000);

  afterAll(async () => {
    await mongoose.disconnect();
    if (replSet) await replSet.stop();
  }, 30000);

  // ─── Tenant Setup ──────────────────────────────────────────────────────────

  describe('POST /api/tenants (SuperAdmin creates tenant)', () => {
    it('should fail without auth', async () => {
      const res = await request(app).post('/api/tenants').send(tenantPayload);
      expect(res.status).toBe(401);
    });
  });

  // ─── Registration ──────────────────────────────────────────────────────────

  describe('POST /api/auth/register', () => {
    // First create the tenant via direct DB insert for testing
    beforeAll(async () => {
      const { Tenant } = await import('../models/tenant.model');
      const { User } = await import('../models/user.model');
      const { UserRole } = await import('../types/roles');
      const bcrypt = await import('bcryptjs');

      const tenant = await Tenant.create({
        name: 'Test Salon',
        slug: 'test-salon',
        timezone: 'America/New_York',
        plan: 'free',
        isActive: true,
      });

      // Create owner directly
      await User.create({
        tenantId: tenant._id,
        email: 'owner@test-salon.com',
        passwordHash: await bcrypt.hash('securePassword123', 4),
        role: UserRole.TENANT_OWNER,
        firstName: 'Jane',
        lastName: 'Doe',
        isActive: true,
      });
    });

    it('should register a customer and return tokens', async () => {
      const res = await request(app).post('/api/auth/register').send(customerPayload);
      expect(res.status).toBe(201);
      expect(res.body.status).toBe('success');
      expect(res.body.data.accessToken).toBeDefined();
      expect(res.body.data.refreshToken).toBeDefined();
      expect(res.body.data.user.email).toBe(customerPayload.email);
      expect(res.body.data.user.passwordHash).toBeUndefined(); // must never leak hash
    });

    it('should return 409 for duplicate email in same tenant', async () => {
      const res = await request(app).post('/api/auth/register').send(customerPayload);
      expect(res.status).toBe(409);
      expect(res.body.code).toBe('CONFLICT');
    });

    it('should return 404 for unknown tenant slug', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({ ...customerPayload, tenantSlug: 'nonexistent-tenant' });
      expect(res.status).toBe(404);
    });

    it('should return 400 for invalid email', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({ ...customerPayload, email: 'not-an-email' });
      expect(res.status).toBe(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
    });

    it('should return 400 for short password', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({ ...customerPayload, password: 'short' });
      expect(res.status).toBe(400);
    });
  });

  // ─── Login ─────────────────────────────────────────────────────────────────

  describe('POST /api/auth/login', () => {
    it('should login with correct credentials', async () => {
      const res = await request(app).post('/api/auth/login').send({
        email: customerPayload.email,
        password: customerPayload.password,
        tenantSlug: 'test-salon',
      });
      expect(res.status).toBe(200);
      expect(res.body.data.accessToken).toBeDefined();
      expect(res.body.data.refreshToken).toBeDefined();
    });

    it('should return 401 for wrong password', async () => {
      const res = await request(app).post('/api/auth/login').send({
        email: customerPayload.email,
        password: 'wrongPassword',
        tenantSlug: 'test-salon',
      });
      expect(res.status).toBe(401);
    });

    it('should return 401 for non-existent user (same message to prevent user enumeration)', async () => {
      const res = await request(app).post('/api/auth/login').send({
        email: 'noone@test-salon.com',
        password: 'anyPassword',
        tenantSlug: 'test-salon',
      });
      expect(res.status).toBe(401);
      // Message should be generic \u2014 don't reveal whether email exists
      expect(res.body.message).toBe('Invalid credentials');
    });
  });

  // ─── Token Refresh ─────────────────────────────────────────────────────────

  describe('POST /api/auth/refresh (token rotation)', () => {
    let refreshToken: string;

    beforeAll(async () => {
      const res = await request(app).post('/api/auth/login').send({
        email: customerPayload.email,
        password: customerPayload.password,
        tenantSlug: 'test-salon',
      });
      refreshToken = res.body.data.refreshToken;
    });

    it('should issue new token pair on valid refresh', async () => {
      const res = await request(app).post('/api/auth/refresh').send({ refreshToken });
      expect(res.status).toBe(200);
      expect(res.body.data.accessToken).toBeDefined();
      expect(res.body.data.refreshToken).toBeDefined();
      // Store the new refresh token for next test
      refreshToken = res.body.data.refreshToken;
    });

    it('should reject the OLD refresh token after rotation (replay attack prevention)', async () => {
      // Login again to get a fresh token
      const loginRes = await request(app).post('/api/auth/login').send({
        email: customerPayload.email,
        password: customerPayload.password,
        tenantSlug: 'test-salon',
      });
      const oldToken = loginRes.body.data.refreshToken;

      // Use it once
      await request(app).post('/api/auth/refresh').send({ refreshToken: oldToken });

      // Try to use it again \u2014 must be rejected
      const replayRes = await request(app).post('/api/auth/refresh').send({ refreshToken: oldToken });
      expect(replayRes.status).toBe(401);
    });
  });

  // ─── Logout ────────────────────────────────────────────────────────────────

  describe('POST /api/auth/logout', () => {
    it('should invalidate the refresh token on logout', async () => {
      const loginRes = await request(app).post('/api/auth/login').send({
        email: customerPayload.email,
        password: customerPayload.password,
        tenantSlug: 'test-salon',
      });
      const { accessToken, refreshToken } = loginRes.body.data;

      // Logout
      const logoutRes = await request(app)
        .post('/api/auth/logout')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ refreshToken });
      expect(logoutRes.status).toBe(200);

      // Refresh after logout must fail
      const refreshRes = await request(app).post('/api/auth/refresh').send({ refreshToken });
      expect(refreshRes.status).toBe(401);
    });
  });

  // ─── Protected Routes ──────────────────────────────────────────────────────

  describe('GET /api/users/me', () => {
    let accessToken: string;

    beforeAll(async () => {
      const res = await request(app).post('/api/auth/login').send({
        email: customerPayload.email,
        password: customerPayload.password,
        tenantSlug: 'test-salon',
      });
      accessToken = res.body.data.accessToken;
    });

    it('should return current user for valid token', async () => {
      const res = await request(app)
        .get('/api/users/me')
        .set('Authorization', `Bearer ${accessToken}`);
      expect(res.status).toBe(200);
      expect(res.body.data.user.email).toBe(customerPayload.email);
    });

    it('should return 401 without token', async () => {
      const res = await request(app).get('/api/users/me');
      expect(res.status).toBe(401);
    });

    it('should return 401 with malformed token', async () => {
      const res = await request(app)
        .get('/api/users/me')
        .set('Authorization', 'Bearer this.is.not.a.token');
      expect(res.status).toBe(401);
    });
  });
});
