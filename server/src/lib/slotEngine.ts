import { DateTime } from 'luxon';
import type { IAvailability } from '../models/availability.model.js';
import type { IBooking } from '../models/booking.model.js';

export interface SlotWindow {
  slotStartUTC: Date;
  slotEndUTC: Date;
}

interface ComputeSlotsParams {
  availability: IAvailability;
  durationMinutes: number;
  /** Start of search range — inclusive. Pass as UTC DateTime, will be converted to staff tz. */
  dateFrom: DateTime;
  /** End of search range — inclusive */
  dateTo: DateTime;
  /** Bookings with status pending/confirmed in the range — used to exclude taken slots */
  existingBookings: IBooking[];
  /** Optional gap between consecutive bookings (e.g. cleanup time), default 0 */
  bufferMinutes?: number;
}

/**
 * Pure slot computation engine — no DB calls, easily unit-tested.
 *
 * Algorithm (per day in [dateFrom, dateTo]):
 *  1. Convert the day to the staff's local timezone
 *  2. Check for an exception on that date:
 *     - isAvailable=false  → skip day entirely
 *     - isAvailable=true   → use exception's start/end times instead of weekly schedule
 *  3. Look up the weeklySchedule for that dayOfWeek
 *  4. For each time window, generate slots of `durationMinutes` with optional buffer
 *  5. Filter out slots that overlap any existing booking
 *  6. Convert resulting slots to UTC and return
 *
 * All times in availability.weeklySchedule are stored in availability.timezone
 * (not UTC) — see ADR-004 for rationale.
 */
export function computeAvailableSlots({
  availability,
  durationMinutes,
  dateFrom,
  dateTo,
  existingBookings,
  bufferMinutes = 0,
}: ComputeSlotsParams): SlotWindow[] {
  const tz = availability.timezone;
  const slots: SlotWindow[] = [];
  const totalMinutes = durationMinutes + bufferMinutes;

  // Build a map of exceptions by date string for O(1) lookup
  const exceptionMap = new Map<string, typeof availability.exceptions[0]>();
  for (const ex of availability.exceptions) {
    exceptionMap.set(ex.date, ex);
  }

  // Build a set of blocked ranges from existing bookings for overlap checks
  const blockedRanges = existingBookings.map((b) => ({
    start: b.slotStartUTC.getTime(),
    end: b.slotEndUTC.getTime(),
  }));

  // Iterate day by day within the range (in staff's local timezone)
  let cursor = dateFrom.setZone(tz).startOf('day');
  const end = dateTo.setZone(tz).endOf('day');

  while (cursor <= end) {
    const dateStr = cursor.toFormat('yyyy-MM-dd'); // YYYY-MM-DD for exception lookup
    const dayOfWeek = cursor.weekday % 7; // Luxon: 1=Mon…7=Sun → 0=Sun…6=Sat

    let windowsForDay: Array<{ startTime: string; endTime: string }> = [];

    const exception = exceptionMap.get(dateStr);
    if (exception) {
      if (!exception.isAvailable) {
        // Day off — skip
        cursor = cursor.plus({ days: 1 });
        continue;
      }
      // Custom hours for this specific day
      if (exception.startTime && exception.endTime) {
        windowsForDay = [{ startTime: exception.startTime, endTime: exception.endTime }];
      }
    } else {
      // Use recurring weekly schedule
      windowsForDay = availability.weeklySchedule.filter((s) => s.dayOfWeek === dayOfWeek);
    }

    for (const window of windowsForDay) {
      const [startH, startM] = window.startTime.split(':').map(Number);
      const [endH, endM] = window.endTime.split(':').map(Number);

      const windowStart = cursor.set({ hour: startH, minute: startM, second: 0, millisecond: 0 });
      const windowEnd = cursor.set({ hour: endH, minute: endM, second: 0, millisecond: 0 });

      let slotStart = windowStart;

      while (slotStart.plus({ minutes: durationMinutes }) <= windowEnd) {
        const slotEnd = slotStart.plus({ minutes: durationMinutes });

        const slotStartMs = slotStart.toUTC().toMillis();
        const slotEndMs = slotEnd.toUTC().toMillis();

        // Skip slots in the past
        if (slotEndMs <= DateTime.utc().toMillis()) {
          slotStart = slotStart.plus({ minutes: totalMinutes });
          continue;
        }

        // Check overlap with any existing booking
        const isBlocked = blockedRanges.some(
          (b) => slotStartMs < b.end && slotEndMs > b.start,
        );

        if (!isBlocked) {
          slots.push({
            slotStartUTC: slotStart.toUTC().toJSDate(),
            slotEndUTC: slotEnd.toUTC().toJSDate(),
          });
        }

        slotStart = slotStart.plus({ minutes: totalMinutes });
      }
    }

    cursor = cursor.plus({ days: 1 });
  }

  return slots;
}
