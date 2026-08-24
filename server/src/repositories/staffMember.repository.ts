import { StaffMember, IStaffMember } from '../models/staffMember.model.js';
import type { CreateStaffMemberDTO, UpdateStaffMemberDTO } from '../schemas/staffMember.schema.js';

export class StaffMemberRepository {
  async findById(tenantId: string, id: string): Promise<IStaffMember | null> {
    return StaffMember.findOne({ _id: id, tenantId }).populate('userId', 'firstName lastName email');
  }

  async findByUserId(tenantId: string, userId: string): Promise<IStaffMember | null> {
    return StaffMember.findOne({ tenantId, userId });
  }

  async findAll(
    tenantId: string,
    filter: { isActive?: boolean; serviceId?: string } = {},
  ): Promise<IStaffMember[]> {
    const query: Record<string, unknown> = { tenantId };
    if (filter.isActive !== undefined) query.isActive = filter.isActive;
    if (filter.serviceId) query.serviceIds = filter.serviceId;
    return StaffMember.find(query).populate('userId', 'firstName lastName email').sort({ createdAt: 1 });
  }

  /** Used by booking engine: find all staff who can perform a given service */
  async findByServiceId(tenantId: string, serviceId: string): Promise<IStaffMember[]> {
    return StaffMember.find({ tenantId, serviceIds: serviceId, isActive: true });
  }

  async create(data: CreateStaffMemberDTO & { tenantId: string }): Promise<IStaffMember> {
    return StaffMember.create(data);
  }

  async update(
    tenantId: string,
    id: string,
    data: UpdateStaffMemberDTO,
  ): Promise<IStaffMember | null> {
    return StaffMember.findOneAndUpdate(
      { _id: id, tenantId },
      data,
      { new: true, runValidators: true },
    );
  }
}

export const staffMemberRepository = new StaffMemberRepository();
