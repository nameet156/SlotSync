/**
 * rbac.test.ts — Cross-tenant isolation and role-based access tests
 *
 * This is the most important test file for Phase 1.
 * It verifies that the multi-tenancy security boundary cannot be crossed.
 *
 * Test principle: spin up TWO real tenants with real users, verify that
 * credentials from Tenant A are silently (or loudly) rejected on Tenant B.
 */

import request from 'supertest';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import type { Express } from 'express';

// ─── Mocks ───────────────────────────────────────────────────────────────────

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

jest.mock('../lib/logger', () => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const pino = require('pino');
  const silent = pino({ level: 'silent' });
  return {
    logger: silent,
    createChildLogger: (b: Record<string, unknown>) => silent.child(b),
  };
});

// ─── Imports ─────────────────────────────────────────────────────────────────

import { createApp } from '../app';

// ─── Helpers ─────────────────────────────────────────────────────────────────

async function createTenantWithOwner(
  app: Express,
  slug: string,
  ownerEmail: string,
): Promise<{ tenantId: string; accessToken: string; refreshToken: string }> {
  // Create tenant + owner directly via DB (avoid needing SuperAdmin token in test setup)
  const { Tenant } = await import('../models/tenant.model');
  const { User } = await import('../models/user.model');
  const { UserRole } = await import('../types/roles');
  const bcrypt = await import('bcryptjs');

  const tenant = await Tenant.create({
    name: `${slug} Salon`,
    slug,
    timezone: 'UTC',
    plan: 'free',
    isActive: true,
  });

  await User.create({
    tenantId: tenant._id,
    email: ownerEmail,
    passwordHash: await bcrypt.hash('ownerPassword123', 4),
    role: UserRole.TENANT_OWNER,
    firstName: 'Owner',
    lastName: 'Test',
    isActive: true,
  });

  // Login to get tokens
  const loginRes = await request(app).post('/api/auth/login').send({
    email: ownerEmail,
    password: 'ownerPassword123',
    tenantSlug: slug,
  });

  return {
    tenantId: String(tenant._id),
    accessToken: loginRes.body.data.accessToken,
    refreshToken: loginRes.body.data.refreshToken,
  };
}

// ─── Tests ───────────────────────────────────────────────────────────────────

describe('RBAC — Cross-Tenant Isolation', () => {
  let replSet: MongoMemoryReplSet;
  let app: Express;

  // Two independent tenants
  let tenantA: { tenantId: string; accessToken: string; refreshToken: string };
  let tenantB: { tenantId: string; accessToken: string; refreshToken: string };

  beforeAll(async () => {
    replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    const uri = replSet.getUri();
    await mongoose.connect(uri);
    app = createApp();

    // Create two separate tenants with their owners
    tenantA = await createTenantWithOwner(app, 'tenant-a', 'owner@tenant-a.com');
    tenantB = await createTenantWithOwner(app, 'tenant-b', 'owner@tenant-b.com');
  }, 60000);

  afterAll(async () => {
    await mongoose.disconnect();
    if (replSet) await replSet.stop();
  }, 30000);

  // ─── THE CORE TEST: Cross-tenant access denial ─────────────────────────────

  describe('Cross-tenant access denial', () => {
    it('Tenant A owner CANNOT list users in Tenant B (valid JWT, wrong tenant)', async () => {
      /**
       * This is the #1 multi-tenant security test.
       * tenantA.accessToken is a valid JWT, signed by our server.
       * But the request targets Tenant B via X-Tenant-Slug header.
       *
       * Expected: 403 Forbidden (not 401 — token is valid, but tenant membership check fails)
       */
      const res = await request(app)
        .get('/api/users')
        .set('Authorization', `Bearer ${tenantA.accessToken}`)
        .set('X-Tenant-Slug', 'tenant-b'); // Targeting Tenant B

      expect(res.status).toBe(403);
      expect(res.body.code).toBe('FORBIDDEN');
    });

    it('Tenant B owner CANNOT access Tenant A users', async () => {
      const res = await request(app)
        .get('/api/users')
        .set('Authorization', `Bearer ${tenantB.accessToken}`)
        .set('X-Tenant-Slug', 'tenant-a');

      expect(res.status).toBe(403);
      expect(res.body.code).toBe('FORBIDDEN');
    });

    it('Tenant A owner CAN list their own users', async () => {
      const res = await request(app)
        .get('/api/users')
        .set('Authorization', `Bearer ${tenantA.accessToken}`)
        .set('X-Tenant-Slug', 'tenant-a');

      expect(res.status).toBe(200);
      expect(res.body.status).toBe('success');
      expect(Array.isArray(res.body.data.users)).toBe(true);
    });
  });

  // ─── Role hierarchy tests ──────────────────────────────────────────────────

  describe('Role hierarchy enforcement', () => {
    let customerAccessToken: string;
    let staffAccessToken: string;

    beforeAll(async () => {
      const { User } = await import('../models/user.model');
      const { UserRole } = await import('../types/roles');
      const bcrypt = await import('bcryptjs');

      // Create a staff member and customer in Tenant A
      await User.create({
        tenantId: tenantA.tenantId,
        email: 'staff@tenant-a.com',
        passwordHash: await bcrypt.hash('staffPass123', 4),
        role: UserRole.STAFF,
        firstName: 'Staff',
        lastName: 'Member',
        isActive: true,
      });

      await User.create({
        tenantId: tenantA.tenantId,
        email: 'customer@tenant-a.com',
        passwordHash: await bcrypt.hash('customerPass123', 4),
        role: UserRole.CUSTOMER,
        firstName: 'Customer',
        lastName: 'User',
        isActive: true,
      });

      const staffLogin = await request(app).post('/api/auth/login').send({
        email: 'staff@tenant-a.com',
        password: 'staffPass123',
        tenantSlug: 'tenant-a',
      });
      staffAccessToken = staffLogin.body.data.accessToken;

      const customerLogin = await request(app).post('/api/auth/login').send({
        email: 'customer@tenant-a.com',
        password: 'customerPass123',
        tenantSlug: 'tenant-a',
      });
      customerAccessToken = customerLogin.body.data.accessToken;
    });

    it('Staff CANNOT list all users (requires TenantAdmin+)', async () => {
      const res = await request(app)
        .get('/api/users')
        .set('Authorization', `Bearer ${staffAccessToken}`)
        .set('X-Tenant-Slug', 'tenant-a');

      expect(res.status).toBe(403);
    });

    it('Customer CANNOT list all users', async () => {
      const res = await request(app)
        .get('/api/users')
        .set('Authorization', `Bearer ${customerAccessToken}`)
        .set('X-Tenant-Slug', 'tenant-a');

      expect(res.status).toBe(403);
    });

    it('TenantOwner CAN list all users in their tenant', async () => {
      const res = await request(app)
        .get('/api/users')
        .set('Authorization', `Bearer ${tenantA.accessToken}`)
        .set('X-Tenant-Slug', 'tenant-a');

      expect(res.status).toBe(200);
    });

    it('Customer CAN access /me (their own profile)', async () => {
      const res = await request(app)
        .get('/api/users/me')
        .set('Authorization', `Bearer ${customerAccessToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.user.email).toBe('customer@tenant-a.com');
    });

    it('Staff CAN access /me', async () => {
      const res = await request(app)
        .get('/api/users/me')
        .set('Authorization', `Bearer ${staffAccessToken}`);

      expect(res.status).toBe(200);
    });
  });

  // ─── Inactive tenant ──────────────────────────────────────────────────────

  describe('Inactive tenant enforcement', () => {
    it('Should return 403 for requests to an inactive tenant', async () => {
      const { Tenant } = await import('../models/tenant.model');

      // Create an inactive tenant
      const inactiveTenant = await Tenant.create({
        name: 'Inactive Biz',
        slug: 'inactive-biz',
        timezone: 'UTC',
        plan: 'free',
        isActive: false,
      });
      expect(inactiveTenant.isActive).toBe(false);

      // Any request to an inactive tenant should be blocked by resolveTenant
      const res = await request(app)
        .get('/api/users')
        .set('Authorization', `Bearer ${tenantA.accessToken}`)
        .set('X-Tenant-Slug', 'inactive-biz');

      expect(res.status).toBe(403);
    });
  });

  // ─── Token validation ─────────────────────────────────────────────────────

  describe('Token validation', () => {
    it('Missing token returns 401', async () => {
      const res = await request(app)
        .get('/api/users')
        .set('X-Tenant-Slug', 'tenant-a');
      expect(res.status).toBe(401);
    });

    it('Malformed token returns 401', async () => {
      const res = await request(app)
        .get('/api/users/me')
        .set('Authorization', 'Bearer not.a.real.jwt');
      expect(res.status).toBe(401);
    });

    it('Tampered token returns 401', async () => {
      // Flip a char in the signature part
      const parts = tenantA.accessToken.split('.');
      parts[2] = parts[2].slice(0, -1) + (parts[2].endsWith('a') ? 'b' : 'a');
      const tampered = parts.join('.');

      const res = await request(app)
        .get('/api/users/me')
        .set('Authorization', `Bearer ${tampered}`);
      expect(res.status).toBe(401);
    });
  });
});
