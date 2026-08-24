/**
 * slotEngine.test.ts
 *
 * Pure unit tests — no database, no MongoDB memory server.
 * The slot engine is a pure function, making it trivially testable.
 */
import { DateTime } from 'luxon';
import { computeAvailableSlots } from '../lib/slotEngine';

// Minimal IAvailability stub
function makeAvailability(overrides: {
  timezone?: string;
  weeklySchedule?: Array<{ dayOfWeek: number; startTime: string; endTime: string }>;
  exceptions?: Array<{
    date: string;
    isAvailable: boolean;
    startTime?: string;
    endTime?: string;
    reason?: string;
  }>;
}) {
  return {
    timezone: overrides.timezone ?? 'UTC',
    weeklySchedule: overrides.weeklySchedule ?? [],
    exceptions: overrides.exceptions ?? [],
  } as never;
}

// A future Monday at 09:00 UTC
function nextMonday(): DateTime {
  let d = DateTime.utc().plus({ days: 1 }).startOf('day');
  while (d.weekday !== 1) d = d.plus({ days: 1 });
  return d;
}

describe('slotEngine — computeAvailableSlots', () => {
  describe('Basic slot generation', () => {
    it('generates correct slots for a simple Mon 9-11 window with 60-min duration', () => {
      const monday = nextMonday();
      const availability = makeAvailability({
        timezone: 'UTC',
        weeklySchedule: [{ dayOfWeek: 1, startTime: '09:00', endTime: '11:00' }],
      });

      const slots = computeAvailableSlots({
        availability,
        durationMinutes: 60,
        dateFrom: monday,
        dateTo: monday,
        existingBookings: [],
      });

      expect(slots).toHaveLength(2);
      expect(slots[0].slotStartUTC.getUTCHours()).toBe(9);
      expect(slots[0].slotEndUTC.getUTCHours()).toBe(10);
      expect(slots[1].slotStartUTC.getUTCHours()).toBe(10);
      expect(slots[1].slotEndUTC.getUTCHours()).toBe(11);
    });

    it('generates no slots when service duration exceeds the available window', () => {
      const monday = nextMonday();
      const availability = makeAvailability({
        timezone: 'UTC',
        weeklySchedule: [{ dayOfWeek: 1, startTime: '09:00', endTime: '09:30' }],
      });

      const slots = computeAvailableSlots({
        availability,
        durationMinutes: 60, // 60-min service won't fit in 30-min window
        dateFrom: monday,
        dateTo: monday,
        existingBookings: [],
      });

      expect(slots).toHaveLength(0);
    });

    it('generates no slots when the day has no weekly schedule entry', () => {
      const monday = nextMonday();
      const availability = makeAvailability({
        timezone: 'UTC',
        // Only Tuesday (dayOfWeek=2) scheduled
        weeklySchedule: [{ dayOfWeek: 2, startTime: '09:00', endTime: '17:00' }],
      });

      const slots = computeAvailableSlots({
        availability,
        durationMinutes: 30,
        dateFrom: monday,
        dateTo: monday,
        existingBookings: [],
      });

      expect(slots).toHaveLength(0);
    });
  });

  describe('Existing booking exclusion', () => {
    it('excludes the slot that overlaps an existing booking', () => {
      const monday = nextMonday();
      const availability = makeAvailability({
        timezone: 'UTC',
        weeklySchedule: [{ dayOfWeek: 1, startTime: '09:00', endTime: '11:00' }],
      });

      const existingBooking = {
        slotStartUTC: monday.set({ hour: 9 }).toJSDate(),
        slotEndUTC: monday.set({ hour: 10 }).toJSDate(),
        status: 'confirmed',
      } as never;

      const slots = computeAvailableSlots({
        availability,
        durationMinutes: 60,
        dateFrom: monday,
        dateTo: monday,
        existingBookings: [existingBooking],
      });

      // 09:00 slot is taken, only 10:00 remains
      expect(slots).toHaveLength(1);
      expect(slots[0].slotStartUTC.getUTCHours()).toBe(10);
    });

    it('returns all slots when existing booking is on a different day', () => {
      const monday = nextMonday();
      const tuesday = monday.plus({ days: 1 });
      const availability = makeAvailability({
        timezone: 'UTC',
        weeklySchedule: [{ dayOfWeek: 1, startTime: '09:00', endTime: '11:00' }],
      });

      const tuesdayBooking = {
        slotStartUTC: tuesday.set({ hour: 9 }).toJSDate(),
        slotEndUTC: tuesday.set({ hour: 10 }).toJSDate(),
        status: 'confirmed',
      } as never;

      const slots = computeAvailableSlots({
        availability,
        durationMinutes: 60,
        dateFrom: monday,
        dateTo: monday,
        existingBookings: [tuesdayBooking],
      });

      expect(slots).toHaveLength(2);
    });
  });

  describe('Exception handling', () => {
    it('returns no slots for a day marked isAvailable=false (day off)', () => {
      const monday = nextMonday();
      const dateStr = monday.toFormat('yyyy-MM-dd');

      const availability = makeAvailability({
        timezone: 'UTC',
        weeklySchedule: [{ dayOfWeek: 1, startTime: '09:00', endTime: '17:00' }],
        exceptions: [{ date: dateStr, isAvailable: false, reason: 'Holiday' }],
      });

      const slots = computeAvailableSlots({
        availability,
        durationMinutes: 60,
        dateFrom: monday,
        dateTo: monday,
        existingBookings: [],
      });

      expect(slots).toHaveLength(0);
    });

    it('uses exception custom hours instead of weekly schedule', () => {
      const monday = nextMonday();
      const dateStr = monday.toFormat('yyyy-MM-dd');

      const availability = makeAvailability({
        timezone: 'UTC',
        weeklySchedule: [{ dayOfWeek: 1, startTime: '09:00', endTime: '17:00' }],
        // Custom hours: only 10:00-12:00 this specific Monday
        exceptions: [{ date: dateStr, isAvailable: true, startTime: '10:00', endTime: '12:00' }],
      });

      const slots = computeAvailableSlots({
        availability,
        durationMinutes: 60,
        dateFrom: monday,
        dateTo: monday,
        existingBookings: [],
      });

      // Should only have 10:00 and 11:00 slots, not the full 09:00-17:00 range
      expect(slots).toHaveLength(2);
      expect(slots[0].slotStartUTC.getUTCHours()).toBe(10);
      expect(slots[1].slotStartUTC.getUTCHours()).toBe(11);
    });
  });

  describe('Multi-day range', () => {
    it('generates slots across multiple days in the range', () => {
      const monday = nextMonday();
      const tuesday = monday.plus({ days: 1 });

      const availability = makeAvailability({
        timezone: 'UTC',
        weeklySchedule: [
          { dayOfWeek: 1, startTime: '09:00', endTime: '10:00' }, // Mon: 1 slot
          { dayOfWeek: 2, startTime: '14:00', endTime: '16:00' }, // Tue: 2 slots
        ],
      });

      const slots = computeAvailableSlots({
        availability,
        durationMinutes: 60,
        dateFrom: monday,
        dateTo: tuesday,
        existingBookings: [],
      });

      expect(slots).toHaveLength(3); // 1 Mon + 2 Tue
    });
  });

  describe('Buffer time', () => {
    it('applies buffer between slots when bufferMinutes is set', () => {
      const monday = nextMonday();
      const availability = makeAvailability({
        timezone: 'UTC',
        weeklySchedule: [{ dayOfWeek: 1, startTime: '09:00', endTime: '11:00' }],
      });

      // 45-min service + 15-min buffer = 60-min total cycle
      const slots = computeAvailableSlots({
        availability,
        durationMinutes: 45,
        bufferMinutes: 15,
        dateFrom: monday,
        dateTo: monday,
        existingBookings: [],
      });

      // 09:00-09:45 (+ 15-min buffer) → next at 10:00-10:45 (+ 15-min buffer) → done (10:00+45+15=11:00)
      expect(slots).toHaveLength(2);
      expect(slots[0].slotStartUTC.getUTCHours()).toBe(9);
      expect(slots[1].slotStartUTC.getUTCHours()).toBe(10);
    });
  });
});
