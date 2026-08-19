import { Tenant, ITenant } from '../models/tenant.model.js';
import type { CreateTenantDTO } from '../schemas/tenant.schema.js';

/**
 * TenantRepository — owns all DB access for the Tenant collection.
 * Tenant is the root entity (not tenant-scoped itself).
 */
export class TenantRepository {
  async findBySlug(slug: string): Promise<ITenant | null> {
    return Tenant.findOne({ slug });
  }

  async findById(id: string): Promise<ITenant | null> {
    return Tenant.findById(id);
  }

  async create(data: Omit<CreateTenantDTO, 'owner'>): Promise<ITenant> {
    return Tenant.create(data);
  }

  async update(
    id: string,
    data: Partial<Omit<ITenant, '_id' | 'slug' | 'createdAt'>>,
  ): Promise<ITenant | null> {
    // slug is immutable — never allow update
    return Tenant.findByIdAndUpdate(id, data, { new: true, runValidators: true });
  }

  async list(): Promise<ITenant[]> {
    return Tenant.find({}).sort({ createdAt: -1 });
  }

  async delete(id: string): Promise<void> {
    await Tenant.findByIdAndDelete(id);
  }
}

export const tenantRepository = new TenantRepository();
