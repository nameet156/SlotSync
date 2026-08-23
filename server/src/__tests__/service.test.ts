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
  const pino = require('pino');
  const silent = pino({ level: 'silent' });
  return { logger: silent, createChildLogger: (b: Record<string, unknown>) => silent.child(b) };
});

import { createApp } from '../app';

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function seedTenantWithAdmin(slug: string) {
  const { Tenant } = await import('../models/tenant.model');
  const { User } = await import('../models/user.model');
  const { UserRole } = await import('../types/roles');
  const bcrypt = await import('bcryptjs');

  const tenant = await Tenant.create({ name: `${slug} Salon`, slug, timezone: 'UTC', plan: 'free', isActive: true });
  await User.create({
    tenantId: tenant._id, email: `admin@${slug}.com`,
    passwordHash: await bcrypt.hash('adminPass123', 4),
    role: UserRole.TENANT_ADMIN, firstName: 'Admin', lastName: 'Test', isActive: true,
  });
  return tenant;
}

async function loginAs(app: Express, email: string, slug: string, password = 'adminPass123') {
  const res = await request(app).post('/api/auth/login').send({ email, password, tenantSlug: slug });
  return res.body.data.accessToken as string;
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('Service Routes', () => {
  let replSet: MongoMemoryReplSet;
  let app: Express;
  let tenantASlug: string;
  let tenantBSlug: string;
  let adminTokenA: string;
  let adminTokenB: string;
  let createdServiceId: string;

  beforeAll(async () => {
    replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    await mongoose.connect(replSet.getUri());
    app = createApp();
    tenantASlug = 'salon-a';
    tenantBSlug = 'salon-b';
    await seedTenantWithAdmin(tenantASlug);
    await seedTenantWithAdmin(tenantBSlug);
    adminTokenA = await loginAs(app, `admin@${tenantASlug}.com`, tenantASlug);
    adminTokenB = await loginAs(app, `admin@${tenantBSlug}.com`, tenantBSlug);
  }, 60000);

  afterAll(async () => {
    await mongoose.disconnect();
    await replSet.stop();
  }, 30000);

  describe('POST /api/services', () => {
    it('creates a service as TenantAdmin → 201', async () => {
      const res = await request(app)
        .post('/api/services')
        .set('Authorization', `Bearer ${adminTokenA}`)
        .set('X-Tenant-Slug', tenantASlug)
        .send({ name: "Women's Haircut", durationMinutes: 60, price: 4500, currency: 'USD' });

      expect(res.status).toBe(201);
      expect(res.body.data.service.name).toBe("Women's Haircut");
      expect(res.body.data.service.price).toBe(4500);
      createdServiceId = res.body.data.service._id;
    });

    it('returns 409 on duplicate service name within same tenant', async () => {
      const res = await request(app)
        .post('/api/services')
        .set('Authorization', `Bearer ${adminTokenA}`)
        .set('X-Tenant-Slug', tenantASlug)
        .send({ name: "Women's Haircut", durationMinutes: 30, price: 2000, currency: 'USD' });

      expect(res.status).toBe(409);
      expect(res.body.code).toBe('CONFLICT');
    });

    it('allows same service name in a different tenant', async () => {
      const res = await request(app)
        .post('/api/services')
        .set('Authorization', `Bearer ${adminTokenB}`)
        .set('X-Tenant-Slug', tenantBSlug)
        .send({ name: "Women's Haircut", durationMinutes: 60, price: 5000, currency: 'USD' });

      expect(res.status).toBe(201);
    });

    it('returns 400 for non-integer price', async () => {
      const res = await request(app)
        .post('/api/services')
        .set('Authorization', `Bearer ${adminTokenA}`)
        .set('X-Tenant-Slug', tenantASlug)
        .send({ name: 'Manicure', durationMinutes: 30, price: 15.99, currency: 'USD' });

      expect(res.status).toBe(400);
    });

    it('returns 400 for duration not a multiple of 5', async () => {
      const res = await request(app)
        .post('/api/services')
        .set('Authorization', `Bearer ${adminTokenA}`)
        .set('X-Tenant-Slug', tenantASlug)
        .send({ name: 'Trim', durationMinutes: 37, price: 1000, currency: 'USD' });

      expect(res.status).toBe(400);
    });
  });

  describe('GET /api/services', () => {
    it('returns only this tenant\'s services (tenant isolation)', async () => {
      const res = await request(app)
        .get('/api/services')
        .set('Authorization', `Bearer ${adminTokenA}`)
        .set('X-Tenant-Slug', tenantASlug);

      expect(res.status).toBe(200);
      const services = res.body.data.services;
      // All returned services must belong to tenant A (none from tenant B)
      for (const svc of services) {
        expect(svc.name).toBeDefined();
      }
      // Tenant A created 1 service (Women's Haircut) — duplicate was rejected
      expect(services.length).toBe(1);
    });

    it('returns 404 when fetching another tenant\'s service by ID', async () => {
      // adminTokenB tries to get Tenant A's service ID using Tenant B context
      const res = await request(app)
        .get(`/api/services/${createdServiceId}`)
        .set('Authorization', `Bearer ${adminTokenB}`)
        .set('X-Tenant-Slug', tenantBSlug);

      // Must be 404, not 403 — don't reveal the service exists in another tenant
      expect(res.status).toBe(404);
    });
  });

  describe('PATCH /api/services/:id', () => {
    it('updates service name as TenantAdmin', async () => {
      const res = await request(app)
        .patch(`/api/services/${createdServiceId}`)
        .set('Authorization', `Bearer ${adminTokenA}`)
        .set('X-Tenant-Slug', tenantASlug)
        .send({ name: "Women's Cut & Style" });

      expect(res.status).toBe(200);
      expect(res.body.data.service.name).toBe("Women's Cut & Style");
    });
  });

  describe('DELETE /api/services/:id (soft-delete)', () => {
    it('deactivates service (sets isActive=false)', async () => {
      const { Tenant } = await import('../models/tenant.model');
      const { User } = await import('../models/user.model');
      const { UserRole } = await import('../types/roles');
      const bcrypt = await import('bcryptjs');

      const tenant = await Tenant.findOne({ slug: tenantASlug });
      await User.create({
        tenantId: tenant!._id, email: `owner@${tenantASlug}.com`,
        passwordHash: await bcrypt.hash('ownerPass123', 4),
        role: UserRole.TENANT_OWNER, firstName: 'Owner', lastName: 'Test', isActive: true,
      });
      const ownerToken = await loginAs(app, `owner@${tenantASlug}.com`, tenantASlug, 'ownerPass123');

      const res = await request(app)
        .delete(`/api/services/${createdServiceId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .set('X-Tenant-Slug', tenantASlug);

      expect(res.status).toBe(200);
      expect(res.body.data.service.isActive).toBe(false);
    });
  });
});
