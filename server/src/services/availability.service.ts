import { availabilityRepository } from '../repositories/availability.repository.js';
import { staffMemberRepository } from '../repositories/staffMember.repository.js';
import { NotFoundError, ValidationError } from '../errors/index.js';
import { DateTime } from 'luxon';
import type { IAvailability } from '../models/availability.model.js';
import type { SetAvailabilityDTO } from '../schemas/availability.schema.js';

export class AvailabilityService {
  /**
   * Validates timezone, checks for overlapping slots, then upserts.
   * PUT semantics: the entire schedule is replaced, not merged.
   */
  async setAvailability(
    tenantId: string,
    staffMemberId: string,
    data: SetAvailabilityDTO,
  ): Promise<IAvailability> {
    const staffMember = await staffMemberRepository.findById(tenantId, staffMemberId);
    if (!staffMember) throw new NotFoundError('Staff member');

    // Validate timezone via Luxon — invalid zones produce an invalid DateTime
    const testDt = DateTime.now().setZone(data.timezone);
    if (!testDt.isValid) {
      throw new ValidationError('Invalid timezone', [
        { path: 'timezone', message: `'${data.timezone}' is not a valid IANA timezone` },
      ]);
    }

    this.validateNoOverlappingSlots(data);

    return availabilityRepository.upsert(tenantId, staffMemberId, data);
  }

  async getAvailability(tenantId: string, staffMemberId: string): Promise<IAvailability> {
    const staffMember = await staffMemberRepository.findById(tenantId, staffMemberId);
    if (!staffMember) throw new NotFoundError('Staff member');

    const availability = await availabilityRepository.findByStaffMember(tenantId, staffMemberId);
    if (!availability) throw new NotFoundError('Availability record');
    return availability;
  }

  private validateNoOverlappingSlots(data: SetAvailabilityDTO): void {
    const byDay: Record<number, Array<{ startTime: string; endTime: string }>> = {};

    for (const slot of data.weeklySchedule) {
      if (!byDay[slot.dayOfWeek]) byDay[slot.dayOfWeek] = [];
      byDay[slot.dayOfWeek].push({ startTime: slot.startTime, endTime: slot.endTime });
    }

    for (const [day, slots] of Object.entries(byDay)) {
      if (slots.length < 2) continue;
      const sorted = [...slots].sort((a, b) => a.startTime.localeCompare(b.startTime));
      for (let i = 0; i < sorted.length - 1; i++) {
        if (sorted[i].endTime > sorted[i + 1].startTime) {
          throw new ValidationError('Overlapping availability slots', [
            {
              path: `weeklySchedule[day=${day}]`,
              message: `Slots overlap on day ${day}: ${sorted[i].startTime}-${sorted[i].endTime} overlaps with ${sorted[i + 1].startTime}-${sorted[i + 1].endTime}`,
            },
          ]);
        }
      }
    }
  }
}

export const availabilityService = new AvailabilityService();
