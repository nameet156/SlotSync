import { staffMemberRepository } from '../repositories/staffMember.repository.js';
import { serviceRepository } from '../repositories/service.repository.js';
import { userRepository } from '../repositories/user.repository.js';
import { availabilityRepository } from '../repositories/availability.repository.js';
import { ConflictError, NotFoundError, ValidationError } from '../errors/index.js';
import { UserRole } from '../types/roles.js';
import type { IStaffMember } from '../models/staffMember.model.js';
import type { CreateStaffMemberDTO, UpdateStaffMemberDTO } from '../schemas/staffMember.schema.js';

export class StaffMemberService {
  /**
   * Validates:
   * 1. userId belongs to this tenant and has role=STAFF
   * 2. No existing StaffMember profile for this user
   * 3. All serviceIds belong to this tenant (prevents cross-tenant service links)
   * Then creates the StaffMember + an empty default Availability document.
   */
  async create(tenantId: string, data: CreateStaffMemberDTO): Promise<IStaffMember> {
    const user = await userRepository.findById(tenantId, data.userId);
    if (!user) throw new NotFoundError('User not found in this tenant');

    if (user.role !== UserRole.STAFF) {
      throw new ValidationError(
        'User must have the Staff role to be assigned as a staff member',
        [{ path: 'userId', message: 'User role must be staff' }],
      );
    }

    const existing = await staffMemberRepository.findByUserId(tenantId, data.userId);
    if (existing) {
      throw new ConflictError('A staff member profile already exists for this user');
    }

    // Validate all serviceIds belong to this tenant — count mismatch means a cross-tenant id
    const services = await serviceRepository.findByIds(tenantId, data.serviceIds);
    if (services.length !== data.serviceIds.length) {
      throw new NotFoundError('One or more services not found in this tenant');
    }

    const staffMember = await staffMemberRepository.create({ ...data, tenantId });

    // Create a default empty Availability document so the staff member always
    // has a valid availability record. The schedule is empty until explicitly set.
    await availabilityRepository.upsert(tenantId, String(staffMember._id), {
      timezone: 'UTC',
      weeklySchedule: [],
      exceptions: [],
    });

    return staffMember;
  }

  async list(
    tenantId: string,
    filter: { isActive?: boolean; serviceId?: string } = {},
  ): Promise<IStaffMember[]> {
    return staffMemberRepository.findAll(tenantId, filter);
  }

  async getById(tenantId: string, id: string): Promise<IStaffMember> {
    const staffMember = await staffMemberRepository.findById(tenantId, id);
    if (!staffMember) throw new NotFoundError('Staff member');
    return staffMember;
  }

  async update(tenantId: string, id: string, data: UpdateStaffMemberDTO): Promise<IStaffMember> {
    if (data.serviceIds && data.serviceIds.length > 0) {
      const services = await serviceRepository.findByIds(tenantId, data.serviceIds);
      if (services.length !== data.serviceIds.length) {
        throw new NotFoundError('One or more services not found in this tenant');
      }
    }
    const updated = await staffMemberRepository.update(tenantId, id, data);
    if (!updated) throw new NotFoundError('Staff member');
    return updated;
  }

  async deactivate(tenantId: string, id: string): Promise<IStaffMember> {
    const updated = await staffMemberRepository.update(tenantId, id, { isActive: false });
    if (!updated) throw new NotFoundError('Staff member');
    return updated;
  }
}

export const staffMemberService = new StaffMemberService();
