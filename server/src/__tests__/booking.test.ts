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

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Returns the next occurrence of a given ISO weekday (1=Mon...7=Sun) that is in the future */
function nextWeekday(isoWeekday: number): DateTime {
  let d = DateTime.utc().plus({ days: 1 }).startOf('day');
  while (d.weekday !== isoWeekday) d = d.plus({ days: 1 });
  return d;
}

describe('Booking Routes', () => {
  let replSet: MongoMemoryReplSet;
  let app: Express;
  let adminToken: string;
  let tenantSlug: string;
  let staffMemberId: string;
  let serviceId: string;
  let firstAvailableSlot: string;
  let createdBookingId: string;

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

    tenantSlug = 'booking-test';
    const tenant = await Tenant.create({
      name: 'Booking Test Salon', slug: tenantSlug,
      timezone: 'UTC', plan: 'free', isActive: true,
    });

    await User.create({
      tenantId: tenant._id, email: `admin@${tenantSlug}.com`,
      passwordHash: await bcrypt.hash('adminPass123', 4),
      role: UserRole.TENANT_ADMIN, firstName: 'Admin', lastName: 'Test', isActive: true,
    });

    const staffUser = await User.create({
      tenantId: tenant._id, email: `staff@${tenantSlug}.com`,
      passwordHash: await bcrypt.hash('pass123', 4),
      role: UserRole.STAFF, firstName: 'Jane', lastName: 'Staff', isActive: true,
    });

    const service = await Service.create({
      tenantId: tenant._id, name: 'Cut', durationMinutes: 60, price: 3000, currency: 'USD',
    });
    serviceId = String(service._id);

    const staffMember = await StaffMember.create({
      tenantId: tenant._id, userId: staffUser._id,
      serviceIds: [service._id], isActive: true,
    });
    staffMemberId = String(staffMember._id);

    // Schedule: Mon–Fri 09:00–17:00 UTC
    const monday = nextWeekday(1);
    await Availability.create({
      tenantId: tenant._id,
      staffMemberId: staffMember._id,
      timezone: 'UTC',
      weeklySchedule: [1, 2, 3, 4, 5].map((day) => ({
        dayOfWeek: day, startTime: '09:00', endTime: '17:00',
      })),
      exceptions: [],
    });

    firstAvailableSlot = monday.set({ hour: 9 }).toISO()!;

    const loginRes = await request(app).post('/api/auth/login')
      .send({ email: `admin@${tenantSlug}.com`, password: 'adminPass123', tenantSlug });
    adminToken = loginRes.body.data.accessToken;
  }, 60000);

  afterAll(async () => {
    await mongoose.disconnect();
    await replSet.stop();
  }, 30000);

  describe('GET /api/bookings/slots (public)', () => {
    it('returns available slots for a valid staff+service+date range', async () => {
      const monday = nextWeekday(1);
      const res = await request(app)
        .get('/api/bookings/slots')
        .set('X-Tenant-Slug', tenantSlug)
        .query({
          staffMemberId,
          serviceId,
          from: monday.toFormat('yyyy-MM-dd'),
          to: monday.toFormat('yyyy-MM-dd'),
        });

      expect(res.status).toBe(200);
      expect(res.body.data.slots.length).toBeGreaterThan(0);
      // Each slot should have slotStartUTC and slotEndUTC
      expect(res.body.data.slots[0]).toHaveProperty('slotStartUTC');
      expect(res.body.data.slots[0]).toHaveProperty('slotEndUTC');
    });

    it('returns 400 when date range exceeds 60 days', async () => {
      const monday = nextWeekday(1);
      const res = await request(app)
        .get('/api/bookings/slots')
        .set('X-Tenant-Slug', tenantSlug)
        .query({
          staffMemberId,
          serviceId,
          from: monday.toFormat('yyyy-MM-dd'),
          to: monday.plus({ days: 61 }).toFormat('yyyy-MM-dd'),
        });

      expect(res.status).toBe(400);
    });
  });

  describe('POST /api/bookings (public — no auth)', () => {
    it('creates a booking → 201 with status=confirmed', async () => {
      const res = await request(app)
        .post('/api/bookings')
        .set('X-Tenant-Slug', tenantSlug)
        .send({
          serviceId,
          staffMemberId,
          slotStartUTC: firstAvailableSlot,
          customerName: 'Alice Smith',
          customerEmail: 'alice@example.com',
        });

      expect(res.status).toBe(201);
      expect(res.body.data.booking.status).toBe('confirmed');
      expect(res.body.data.booking.customerEmail).toBe('alice@example.com');
      createdBookingId = res.body.data.booking._id;
    });

    it('returns 409 when booking the same slot again', async () => {
      const res = await request(app)
        .post('/api/bookings')
        .set('X-Tenant-Slug', tenantSlug)
        .send({
          serviceId,
          staffMemberId,
          slotStartUTC: firstAvailableSlot,
          customerName: 'Bob Jones',
          customerEmail: 'bob@example.com',
        });

      expect(res.status).toBe(409);
      expect(res.body.code).toBe('CONFLICT');
    });

    it('returns 400 for a past slot', async () => {
      const pastSlot = DateTime.utc().minus({ hours: 1 }).toISO();
      const res = await request(app)
        .post('/api/bookings')
        .set('X-Tenant-Slug', tenantSlug)
        .send({
          serviceId,
          staffMemberId,
          slotStartUTC: pastSlot,
          customerName: 'Charlie',
          customerEmail: 'charlie@example.com',
        });

      expect(res.status).toBe(400);
    });

    it('returns 400 for a slot time not matching the schedule (03:15 is outside 09:00-17:00)', async () => {
      const monday = nextWeekday(1);
      // 03:15 is clearly not in the 09:00-17:00 schedule
      const offScheduleSlot = monday.set({ hour: 3, minute: 15 }).toISO();

      const res = await request(app)
        .post('/api/bookings')
        .set('X-Tenant-Slug', tenantSlug)
        .send({
          serviceId,
          staffMemberId,
          slotStartUTC: offScheduleSlot,
          customerName: 'Dave',
          customerEmail: 'dave@example.com',
        });

      expect(res.status).toBe(400);
    });
  });

  describe('GET /api/bookings (authenticated)', () => {
    it('lists bookings for the tenant → 200', async () => {
      const res = await request(app)
        .get('/api/bookings')
        .set('Authorization', `Bearer ${adminToken}`)
        .set('X-Tenant-Slug', tenantSlug);

      expect(res.status).toBe(200);
      expect(res.body.data.bookings.length).toBeGreaterThanOrEqual(1);
      expect(res.body.data.total).toBeGreaterThanOrEqual(1);
    });

    it('returns 401 without auth token', async () => {
      const res = await request(app)
        .get('/api/bookings')
        .set('X-Tenant-Slug', tenantSlug);

      expect(res.status).toBe(401);
    });
  });

  describe('PATCH /api/bookings/:id/status — state machine', () => {
    it('confirms a pending booking → 200', async () => {
      // Create a new pending booking first (we'll manipulate it)
      const { Booking, BookingStatus } = await import('../models/booking.model');
      const monday = nextWeekday(1);
      const secondSlot = monday.set({ hour: 10 }).toISO()!;

      const res = await request(app)
        .post('/api/bookings')
        .set('X-Tenant-Slug', tenantSlug)
        .send({
          serviceId, staffMemberId,
          slotStartUTC: secondSlot,
          customerName: 'Eve', customerEmail: 'eve@example.com',
        });
      expect(res.status).toBe(201);
      const bookingId = res.body.data.booking._id;

      // Manually set to pending for testing
      await Booking.findByIdAndUpdate(bookingId, { status: BookingStatus.PENDING });

      const transitionRes = await request(app)
        .patch(`/api/bookings/${bookingId}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .set('X-Tenant-Slug', tenantSlug)
        .send({ status: 'confirmed' });

      expect(transitionRes.status).toBe(200);
      expect(transitionRes.body.data.booking.status).toBe('confirmed');
    });

    it('rejects illegal transition completed → cancelled → 400', async () => {
      const { Booking, BookingStatus } = await import('../models/booking.model');
      const monday = nextWeekday(1);
      const thirdSlot = monday.set({ hour: 11 }).toISO()!;

      const bookingRes = await request(app)
        .post('/api/bookings')
        .set('X-Tenant-Slug', tenantSlug)
        .send({
          serviceId, staffMemberId,
          slotStartUTC: thirdSlot,
          customerName: 'Frank', customerEmail: 'frank@example.com',
        });
      const bookingId = bookingRes.body.data.booking._id;

      // Mark as completed
      await Booking.findByIdAndUpdate(bookingId, { status: BookingStatus.COMPLETED });

      const res = await request(app)
        .patch(`/api/bookings/${bookingId}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .set('X-Tenant-Slug', tenantSlug)
        .send({ status: 'cancelled' });

      expect(res.status).toBe(400);
    });
  });
});
