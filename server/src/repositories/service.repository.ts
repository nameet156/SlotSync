import { Service, IService } from '../models/service.model.js';
import type { CreateServiceDTO, UpdateServiceDTO } from '../schemas/service.schema.js';

/**
 * ServiceRepository — all query methods require tenantId as the first argument.
 * This is the compile-time enforcement of tenant scoping: it is a TypeScript
 * error to call these methods without a tenantId.
 */
export class ServiceRepository {
  async findById(tenantId: string, id: string): Promise<IService | null> {
    return Service.findOne({ _id: id, tenantId });
  }

  async findAll(
    tenantId: string,
    filter: { isActive?: boolean } = {},
  ): Promise<IService[]> {
    const query: Record<string, unknown> = { tenantId };
    if (filter.isActive !== undefined) query.isActive = filter.isActive;
    return Service.find(query).sort({ name: 1 });
  }

  /** Used by booking engine and StaffMember service to validate service ownership */
  async findByIds(tenantId: string, ids: string[]): Promise<IService[]> {
    return Service.find({ _id: { $in: ids }, tenantId });
  }

  async findByName(tenantId: string, name: string): Promise<IService | null> {
    // Case-insensitive name check for uniqueness enforcement
    return Service.findOne({
      tenantId,
      name: { $regex: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
    });
  }

  async create(data: CreateServiceDTO & { tenantId: string }): Promise<IService> {
    return Service.create(data);
  }

  async update(tenantId: string, id: string, data: UpdateServiceDTO): Promise<IService | null> {
    return Service.findOneAndUpdate(
      { _id: id, tenantId },
      data,
      { new: true, runValidators: true },
    );
  }
}

export const serviceRepository = new ServiceRepository();
