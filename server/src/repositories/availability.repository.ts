import { Availability, IAvailability } from '../models/availability.model.js';
import type { SetAvailabilityDTO } from '../schemas/availability.schema.js';

export class AvailabilityRepository {
  async findByStaffMember(
    tenantId: string,
    staffMemberId: string,
  ): Promise<IAvailability | null> {
    return Availability.findOne({ tenantId, staffMemberId });
  }

  /**
   * Upsert — creates or fully replaces the availability document.
   * PUT semantics: idempotent, the whole schedule is replaced, not merged.
   * This avoids complex partial-update logic and stale slot accumulation.
   */
  async upsert(
    tenantId: string,
    staffMemberId: string,
    data: SetAvailabilityDTO,
  ): Promise<IAvailability> {
    return Availability.findOneAndUpdate(
      { tenantId, staffMemberId },
      { tenantId, staffMemberId, ...data },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
    ) as Promise<IAvailability>;
  }

  async deleteByStaffMember(tenantId: string, staffMemberId: string): Promise<void> {
    await Availability.deleteOne({ tenantId, staffMemberId });
  }
}

export const availabilityRepository = new AvailabilityRepository();
