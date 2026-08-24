import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { DateTime } from 'luxon';
import { env } from '../config/env.js';
import { Tenant } from '../models/tenant.model.js';
import { User } from '../models/user.model.js';
import { Service } from '../models/service.model.js';
import { StaffMember } from '../models/staffMember.model.js';
import { Availability } from '../models/availability.model.js';
import { Booking, BookingStatus } from '../models/booking.model.js';
import { UserRole } from '../types/roles.js';

(async () => {
  try {
    console.log('🌱 Starting database seed...');
    console.log(`🔌 Connecting to MongoDB at ${env.MONGODB_URI}...`);
    await mongoose.connect(env.MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    // 1. Drop existing database for idempotent seeding
    console.log('🧹 Dropping existing database collections...');
    await mongoose.connection.dropDatabase();
    console.log('✅ Database dropped');

    // 2. Create Tenant
    console.log('🏢 Creating tenant...');
    const tenant = await Tenant.create({
      name: 'Glamour Cuts',
      slug: 'glamour-cuts',
      timezone: 'America/New_York',
      plan: 'pro',
      isActive: true,
      allowedOrigins: ['http://localhost:5173', 'http://localhost:3000'],
    });
    console.log(`🏢 Tenant created: ${tenant.name} (slug: ${tenant.slug}, id: ${tenant._id})`);

    // 3. Create Users
    console.log('👥 Creating users...');
    const passwordHash = await bcrypt.hash('Password123!', 4);

    const usersData = [
      {
        tenantId: tenant._id,
        email: 'owner@glamour-cuts.com',
        passwordHash,
        role: UserRole.TENANT_OWNER,
        firstName: 'Sarah',
        lastName: 'Mitchell',
        isActive: true,
      },
      {
        tenantId: tenant._id,
        email: 'admin@glamour-cuts.com',
        passwordHash,
        role: UserRole.TENANT_ADMIN,
        firstName: 'Marcus',
        lastName: 'Chen',
        isActive: true,
      },
      {
        tenantId: tenant._id,
        email: 'jane@glamour-cuts.com',
        passwordHash,
        role: UserRole.STAFF,
        firstName: 'Jane',
        lastName: 'Rivera',
        isActive: true,
      },
      {
        tenantId: tenant._id,
        email: 'alex@glamour-cuts.com',
        passwordHash,
        role: UserRole.STAFF,
        firstName: 'Alex',
        lastName: 'Kim',
        isActive: true,
      },
      {
        tenantId: tenant._id,
        email: 'taylor@glamour-cuts.com',
        passwordHash,
        role: UserRole.STAFF,
        firstName: 'Taylor',
        lastName: 'Brooks',
        isActive: true,
      },
    ];

    const users = await User.insertMany(usersData);
    console.log(`👥 Users created (${users.length} total)`);

    const janeUser = users.find((u) => u.email === 'jane@glamour-cuts.com')!;
    const alexUser = users.find((u) => u.email === 'alex@glamour-cuts.com')!;
    const taylorUser = users.find((u) => u.email === 'taylor@glamour-cuts.com')!;

    // 4. Create Services
    console.log('💇 Creating services...');
    const servicesData = [
      {
        tenantId: tenant._id,
        name: 'Classic Haircut',
        description: 'Traditional haircut and styling tailored to your look',
        durationMinutes: 30,
        price: 3500, // $35.00
        currency: 'USD',
        color: '#6366f1',
        isActive: true,
      },
      {
        tenantId: tenant._id,
        name: 'Precision Fade',
        description: 'Clean skin or shadow fade with razor finish',
        durationMinutes: 45,
        price: 4500, // $45.00
        currency: 'USD',
        color: '#8b5cf6',
        isActive: true,
      },
      {
        tenantId: tenant._id,
        name: 'Full Color',
        description: 'Single-process all-over color transformation',
        durationMinutes: 120,
        price: 15000, // $150.00
        currency: 'USD',
        color: '#ec4899',
        isActive: true,
      },
      {
        tenantId: tenant._id,
        name: 'Balayage',
        description: 'Hand-painted highlights for a natural sun-kissed effect',
        durationMinutes: 150,
        price: 22000, // $220.00
        currency: 'USD',
        color: '#f59e0b',
        isActive: true,
      },
      {
        tenantId: tenant._id,
        name: 'Beard Trim',
        description: 'Shaping, line up, and hot towel beard conditioning',
        durationMinutes: 15,
        price: 1500, // $15.00
        currency: 'USD',
        color: '#10b981',
        isActive: true,
      },
      {
        tenantId: tenant._id,
        name: 'Deep Conditioning',
        description: 'Nourishing moisture treatment for damaged or dry hair',
        durationMinutes: 45,
        price: 5000, // $50.00
        currency: 'USD',
        color: '#06b6d4',
        isActive: true,
      },
    ];

    const services = await Service.insertMany(servicesData);
    console.log(`💇 Services created (${services.length} total)`);

    const classicHaircut = services.find((s) => s.name === 'Classic Haircut')!;
    const precisionFade = services.find((s) => s.name === 'Precision Fade')!;
    const fullColor = services.find((s) => s.name === 'Full Color')!;
    const balayage = services.find((s) => s.name === 'Balayage')!;
    const beardTrim = services.find((s) => s.name === 'Beard Trim')!;
    const deepConditioning = services.find((s) => s.name === 'Deep Conditioning')!;

    // 5. Create StaffMembers
    console.log('✂️ Creating staff members...');
    const staffMembersData = [
      {
        tenantId: tenant._id,
        userId: janeUser._id,
        serviceIds: [classicHaircut._id, precisionFade._id, beardTrim._id],
        bio: 'Senior stylist specializing in men and women precision cuts and beard styling.',
        isActive: true,
      },
      {
        tenantId: tenant._id,
        userId: alexUser._id,
        serviceIds: [classicHaircut._id, fullColor._id, balayage._id, deepConditioning._id],
        bio: 'Master colorist with over 8 years experience creating vibrant hair transformations.',
        isActive: true,
      },
      {
        tenantId: tenant._id,
        userId: taylorUser._id,
        serviceIds: [classicHaircut._id, precisionFade._id, beardTrim._id, deepConditioning._id],
        bio: 'Barber and stylist passionate about crisp fades, beard care, and hair restoration.',
        isActive: true,
      },
    ];

    const staffMembers = await StaffMember.insertMany(staffMembersData);
    console.log(`✂️ Staff members created (${staffMembers.length} total)`);

    const janeStaff = staffMembers.find((sm) => sm.userId.toString() === janeUser._id.toString())!;

    // 6. Create Availability
    console.log('📅 Creating staff availability schedules...');
    const availabilitiesData = [
      {
        tenantId: tenant._id,
        staffMemberId: janeStaff._id,
        timezone: 'America/New_York',
        weeklySchedule: [
          { dayOfWeek: 1, startTime: '09:00', endTime: '17:00' }, // Mon
          { dayOfWeek: 2, startTime: '09:00', endTime: '17:00' }, // Tue
          { dayOfWeek: 3, startTime: '09:00', endTime: '17:00' }, // Wed
          { dayOfWeek: 4, startTime: '09:00', endTime: '17:00' }, // Thu
          { dayOfWeek: 5, startTime: '09:00', endTime: '17:00' }, // Fri
          { dayOfWeek: 6, startTime: '10:00', endTime: '14:00' }, // Sat
        ],
        exceptions: [],
      },
      {
        tenantId: tenant._id,
        staffMemberId: staffMembers.find((sm) => sm.userId.toString() === alexUser._id.toString())!._id,
        timezone: 'America/New_York',
        weeklySchedule: [
          { dayOfWeek: 1, startTime: '10:00', endTime: '18:00' }, // Mon
          { dayOfWeek: 2, startTime: '10:00', endTime: '18:00' }, // Tue
          { dayOfWeek: 3, startTime: '10:00', endTime: '18:00' }, // Wed
          { dayOfWeek: 4, startTime: '10:00', endTime: '18:00' }, // Thu
          { dayOfWeek: 5, startTime: '10:00', endTime: '18:00' }, // Fri
        ],
        exceptions: [],
      },
      {
        tenantId: tenant._id,
        staffMemberId: staffMembers.find((sm) => sm.userId.toString() === taylorUser._id.toString())!._id,
        timezone: 'America/New_York',
        weeklySchedule: [
          { dayOfWeek: 2, startTime: '11:00', endTime: '19:00' }, // Tue
          { dayOfWeek: 3, startTime: '11:00', endTime: '19:00' }, // Wed
          { dayOfWeek: 4, startTime: '11:00', endTime: '19:00' }, // Thu
          { dayOfWeek: 5, startTime: '11:00', endTime: '19:00' }, // Fri
          { dayOfWeek: 6, startTime: '11:00', endTime: '19:00' }, // Sat
        ],
        exceptions: [],
      },
    ];

    const availabilities = await Availability.insertMany(availabilitiesData);
    console.log(`📅 Availability schedules created (${availabilities.length} total)`);

    // 7. Create Sample Bookings
    console.log('🎟️ Creating sample bookings...');
    let nextMonday = DateTime.utc().plus({ days: 1 }).startOf('day');
    while (nextMonday.weekday !== 1) {
      nextMonday = nextMonday.plus({ days: 1 });
    }

    const bookingSlots = [
      {
        start: nextMonday.set({ hour: 9, minute: 0, second: 0, millisecond: 0 }),
        customerName: 'Emily Watson',
        customerEmail: 'emily.watson@example.com',
        customerPhone: '+1-555-0101',
        notes: 'First-time customer consultation',
      },
      {
        start: nextMonday.set({ hour: 10, minute: 0, second: 0, millisecond: 0 }),
        customerName: 'David Miller',
        customerEmail: 'david.miller@example.com',
        customerPhone: '+1-555-0102',
        notes: 'Regular haircut before job interview',
      },
      {
        start: nextMonday.set({ hour: 11, minute: 0, second: 0, millisecond: 0 }),
        customerName: 'Sophia Rodriguez',
        customerEmail: 'sophia.rodriguez@example.com',
        customerPhone: '+1-555-0103',
        notes: 'Prefers scissors over clippers',
      },
    ];

    const bookingsData = bookingSlots.map((slot) => {
      const slotStartUTC = slot.start.toJSDate();
      const slotEndUTC = slot.start.plus({ minutes: classicHaircut.durationMinutes }).toJSDate();
      return {
        tenantId: tenant._id,
        serviceId: classicHaircut._id,
        staffMemberId: janeStaff._id,
        customerName: slot.customerName,
        customerEmail: slot.customerEmail,
        customerPhone: slot.customerPhone,
        notes: slot.notes,
        slotStartUTC,
        slotEndUTC,
        status: BookingStatus.CONFIRMED,
      };
    });

    const bookings = await Booking.insertMany(bookingsData);
    console.log(`🎟️ Sample bookings created (${bookings.length} total)`);

    // 8. Summary table
    console.log('\n==================================================');
    console.log('🎉 SEEDING COMPLETE');
    console.log('==================================================');
    console.table([
      { Entity: 'Tenant', Count: 1, Details: 'Glamour Cuts (slug: glamour-cuts)' },
      { Entity: 'Users', Count: users.length, Details: '1 Owner, 1 Admin, 3 Staff' },
      { Entity: 'Services', Count: services.length, Details: 'Haircut, Fade, Color, Balayage, Beard, Deep Cond' },
      { Entity: 'Staff Profiles', Count: staffMembers.length, Details: 'Jane Rivera, Alex Kim, Taylor Brooks' },
      { Entity: 'Availabilities', Count: availabilities.length, Details: 'Weekly recurring schedules in America/New_York' },
      { Entity: 'Bookings', Count: bookings.length, Details: `3 bookings on ${nextMonday.toISODate()} for Jane Rivera` },
    ]);

    console.log('\n🔑 Demo Login Credentials:');
    console.log('--------------------------------------------------');
    console.log('Tenant Slug:  glamour-cuts');
    console.log('Owner:        owner@glamour-cuts.com / Password123!');
    console.log('Admin:        admin@glamour-cuts.com / Password123!');
    console.log('Staff 1:      jane@glamour-cuts.com  / Password123!');
    console.log('Staff 2:      alex@glamour-cuts.com  / Password123!');
    console.log('Staff 3:      taylor@glamour-cuts.com / Password123!');
    console.log('--------------------------------------------------\n');

    await mongoose.disconnect();
    console.log('🔌 Disconnected from MongoDB');
    process.exit(0);
  } catch (error) {
    console.error('❌ Database seeding failed:', error);
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
    process.exit(1);
  }
})();
