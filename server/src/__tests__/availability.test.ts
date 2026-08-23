import request from 'supertest';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import type { Express } from 'express';

jest.mock('../config/env', () => ({
  env: {
    NODE_ENV: 'test', PORT: 3000, MONGODB_URI: 'will-be-overridden', REDIS_URL: '',
    JWT_ACCESS_SECRET: 'test-access-secret-32chars-minimum',
    JWT_REFRESH_SECRET: 'test-refresh-secret-32chars-minimum',
    JWT_ACCESS_EXPIRY: '15m', JWT_REFRESH_EXPIRY: '7d',
    BCRYPT_ROUNDS: 4, LOG_LEVEL: 'silent', CORS_ORIGIN: '*',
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

describe('Availability Routes', () => {
  let replSet: MongoMemoryReplSet;
  let app: Express;
  let adminToken: string;
  let staffMemberId: string;

  beforeAll(async () => {
    replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    await mongoose.connect(replSet.getUri());
    app = createApp();

    const { Tenant } = await import('../models/tenant.model');
    const { User } = await import('../models/user.model');
    const { Service } = await import('../models/service.model');
    const { StaffMember } = await import('../models/staffMember.model');
    const { Availability } = await import('../models/availability.model');
    const { UserRole } = await import('../types/roles');
    const bcrypt = await import('bcryptjs');

    const tenant = await Tenant.create({
      name: 'Avail Test Salon', slug: 'avail-test', timezone: 'America/New_York',
      plan: 'free', isActive: true,
    });

    await User.create({
      tenantId: tenant._id, email: 'admin@avail-test.com',
      passwordHash: await bcrypt.hash('adminPass123', 4),
      role: UserRole.TENANT_ADMIN, firstName: 'Admin', lastName: 'Test', isActive: true,
    });

    const staffUser = await User.create({
      tenantId: tenant._id, email: 'stylist@avail-test.com',
      passwordHash: await bcrypt.hash('stylePass123', 4),
      role: UserRole.STAFF, firstName: 'Alex', lastName: 'Stylist', isActive: true,
    });

    const service = await Service.create({
      tenantId: tenant._id, name: 'Cut', durationMinutes: 30, price: 2500, currency: 'USD',
    });

    const staffMember = await StaffMember.create({
      tenantId: tenant._id, userId: staffUser._id, serviceIds: [service._id], isActive: true,
    });
    staffMemberId = String(staffMember._id);

    // Create default empty availability
    await Availability.create({
      tenantId: tenant._id, staffMemberId: staffMember._id,
      timezone: 'UTC', weeklySchedule: [], exceptions: [],
    });

    const loginRes = await request(app).post('/api/auth/login')
      .send({ email: 'admin@avail-test.com', password: 'adminPass123', tenantSlug: 'avail-test' });
    adminToken = loginRes.body.data.accessToken;
  }, 60000);

  afterAll(async () => {
    await mongoose.disconnect();
    await replSet.stop();
  }, 30000);

  describe('PUT /api/staff/:id/availability', () => {
    it('sets a weekly schedule → 200', async () => {
      const res = await request(app)
        .put(`/api/staff/${staffMemberId}/availability`)
        .set('Authorization', `Bearer ${adminToken}`)
        .set('X-Tenant-Slug', 'avail-test')
        .send({
          timezone: 'America/New_York',
          weeklySchedule: [
            { dayOfWeek: 1, startTime: '09:00', endTime: '17:00' }, // Monday
            { dayOfWeek: 2, startTime: '09:00', endTime: '17:00' }, // Tuesday
            { dayOfWeek: 3, startTime: '09:00', endTime: '17:00' }, // Wednesday
          ],
          exceptions: [],
        });

      expect(res.status).toBe(200);
      expect(res.body.data.availability.weeklySchedule).toHaveLength(3);
      expect(res.body.data.availability.timezone).toBe('America/New_York');
    });

    it('is idempotent — second PUT replaces the first', async () => {
      const res = await request(app)
        .put(`/api/staff/${staffMemberId}/availability`)
        .set('Authorization', `Bearer ${adminToken}`)
        .set('X-Tenant-Slug', 'avail-test')
        .send({
          timezone: 'America/Chicago',
          weeklySchedule: [
            { dayOfWeek: 5, startTime: '10:00', endTime: '14:00' }, // Friday only
          ],
          exceptions: [],
        });

      expect(res.status).toBe(200);
      // Should have 1 slot now (replaced), not 3+1
      expect(res.body.data.availability.weeklySchedule).toHaveLength(1);
      expect(res.body.data.availability.timezone).toBe('America/Chicago');
    });

    it('returns 400 for overlapping slots on the same day', async () => {
      const res = await request(app)
        .put(`/api/staff/${staffMemberId}/availability`)
        .set('Authorization', `Bearer ${adminToken}`)
        .set('X-Tenant-Slug', 'avail-test')
        .send({
          timezone: 'UTC',
          weeklySchedule: [
            { dayOfWeek: 1, startTime: '09:00', endTime: '13:00' },
            { dayOfWeek: 1, startTime: '12:00', endTime: '17:00' }, // overlaps at 12–13
          ],
        });

      expect(res.status).toBe(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
    });

    it('returns 400 for invalid timezone', async () => {
      const res = await request(app)
        .put(`/api/staff/${staffMemberId}/availability`)
        .set('Authorization', `Bearer ${adminToken}`)
        .set('X-Tenant-Slug', 'avail-test')
        .send({
          timezone: 'Not/AReal/Timezone',
          weeklySchedule: [],
        });

      expect(res.status).toBe(400);
    });

    it('returns 400 for endTime before startTime', async () => {
      const res = await request(app)
        .put(`/api/staff/${staffMemberId}/availability`)
        .set('Authorization', `Bearer ${adminToken}`)
        .set('X-Tenant-Slug', 'avail-test')
        .send({
          timezone: 'UTC',
          weeklySchedule: [
            { dayOfWeek: 1, startTime: '17:00', endTime: '09:00' }, // end before start
          ],
        });

      expect(res.status).toBe(400);
    });

    it('sets exceptions (time off)', async () => {
      const res = await request(app)
        .put(`/api/staff/${staffMemberId}/availability`)
        .set('Authorization', `Bearer ${adminToken}`)
        .set('X-Tenant-Slug', 'avail-test')
        .send({
          timezone: 'America/New_York',
          weeklySchedule: [{ dayOfWeek: 1, startTime: '09:00', endTime: '17:00' }],
          exceptions: [
            { date: '2025-12-25', isAvailable: false, reason: 'Christmas' },
            { date: '2026-01-01', isAvailable: false, reason: 'New Year' },
          ],
        });

      expect(res.status).toBe(200);
      expect(res.body.data.availability.exceptions).toHaveLength(2);
    });
  });

  describe('GET /api/staff/:id/availability', () => {
    it('returns the current availability document', async () => {
      const res = await request(app)
        .get(`/api/staff/${staffMemberId}/availability`)
        .set('Authorization', `Bearer ${adminToken}`)
        .set('X-Tenant-Slug', 'avail-test');

      expect(res.status).toBe(200);
      expect(res.body.data.availability.staffMemberId).toBe(staffMemberId);
      expect(res.body.data.availability.exceptions).toHaveLength(2);
    });
  });
});
