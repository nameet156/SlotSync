/**
 * concurrency.test.ts
 *
 * THE critical test. Fires N parallel requests for the same time slot and
 * asserts exactly 1 succeeds (201) while all others are rejected (409).
 *
 * This proves the unique compound index on (tenantId, staffMemberId, slotStartUTC)
 * correctly prevents double-booking under real concurrent load — no application-
 * level locking required.
 */
import request from 'supertest';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { DateTime } from 'luxon';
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

describe('Concurrency — Double-Booking Prevention', () => {
  let replSet: MongoMemoryReplSet;
  let app: Express;
  let tenantSlug: string;
  let staffMemberId: string;
  let serviceId: string;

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

    tenantSlug = 'concurrency-test';
    const tenant = await Tenant.create({
      name: 'Concurrency Test', slug: tenantSlug,
      timezone: 'UTC', plan: 'free', isActive: true,
    });

    const staffUser = await User.create({
      tenantId: tenant._id, email: `staff@${tenantSlug}.com`,
      passwordHash: await bcrypt.hash('pass', 4),
      role: UserRole.STAFF, firstName: 'Concurrent', lastName: 'Staff', isActive: true,
    });

    const service = await Service.create({
      tenantId: tenant._id, name: 'Concurrency Service',
      durationMinutes: 60, price: 1000, currency: 'USD',
    });
    serviceId = String(service._id);

    const staffMember = await StaffMember.create({
      tenantId: tenant._id, userId: staffUser._id,
      serviceIds: [service._id], isActive: true,
    });
    staffMemberId = String(staffMember._id);

    // Open schedule: Mon–Fri 09:00–17:00
    await Availability.create({
      tenantId: tenant._id,
      staffMemberId: staffMember._id,
      timezone: 'UTC',
      weeklySchedule: [1, 2, 3, 4, 5].map((day) => ({
        dayOfWeek: day, startTime: '09:00', endTime: '17:00',
      })),
      exceptions: [],
    });
  }, 60000);

  afterAll(async () => {
    await mongoose.disconnect();
    await replSet.stop();
  }, 30000);

  it('exactly 1 of 10 concurrent requests for the same slot succeeds', async () => {
    // Pick next Monday at 09:00 UTC as the contested slot
    let targetDay = DateTime.utc().plus({ days: 1 }).startOf('day');
    while (targetDay.weekday !== 1) targetDay = targetDay.plus({ days: 1 });
    const slotStartUTC = targetDay.set({ hour: 9 }).toISO()!;

    const N = 10;

    // Fire all requests concurrently — Promise.allSettled ensures we see all results
    const responses = await Promise.allSettled(
      Array.from({ length: N }, (_, i) =>
        request(app)
          .post('/api/bookings')
          .set('X-Tenant-Slug', tenantSlug)
          .send({
            serviceId,
            staffMemberId,
            slotStartUTC,
            customerName: `Customer ${i}`,
            customerEmail: `customer${i}@example.com`,
          }),
      ),
    );

    const statuses = responses.map((r) =>
      r.status === 'fulfilled' ? r.value.status : 'rejected',
    );

    const successes = statuses.filter((s) => s === 201);
    const conflicts = statuses.filter((s) => s === 409);

    console.log(`Concurrency test: ${successes.length} success, ${conflicts.length} conflicts out of ${N} requests`);

    // THE assertion: exactly one request wins, all others get 409
    expect(successes).toHaveLength(1);
    expect(conflicts).toHaveLength(N - 1);
  }, 30000);

  it('correctly handles 5 concurrent requests across 5 different slots (all succeed)', async () => {
    let targetDay = DateTime.utc().plus({ days: 1 }).startOf('day');
    while (targetDay.weekday !== 1) targetDay = targetDay.plus({ days: 1 });

    const slots = [10, 11, 12, 13, 14].map((h) =>
      targetDay.set({ hour: h }).toISO()!,
    );

    const responses = await Promise.allSettled(
      slots.map((slotStartUTC, i) =>
        request(app)
          .post('/api/bookings')
          .set('X-Tenant-Slug', tenantSlug)
          .send({
            serviceId,
            staffMemberId,
            slotStartUTC,
            customerName: `Unique Customer ${i}`,
            customerEmail: `unique${i}@example.com`,
          }),
      ),
    );

    const statuses = responses.map((r) =>
      r.status === 'fulfilled' ? r.value.status : 'rejected',
    );

    // All 5 should succeed since they're different slots
    expect(statuses.every((s) => s === 201)).toBe(true);
  }, 30000);
});
