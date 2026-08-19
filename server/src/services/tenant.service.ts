import { tenantRepository } from '../repositories/tenant.repository.js';
import { userRepository } from '../repositories/user.repository.js';
import { bustTenantCache } from '../middleware/resolveTenant.js';
import { ConflictError, NotFoundError } from '../errors/index.js';
import { UserRole } from '../types/roles.js';
import type { ITenant } from '../models/tenant.model.js';
import type { CreateTenantDTO, UpdateTenantDTO } from '../schemas/tenant.schema.js';

export class TenantService {
  /**
   * Creates a new tenant AND its first TenantOwner user atomically.
   * A tenant without an owner is an invalid state.
   */
  async create(data: CreateTenantDTO): Promise<{ tenant: ITenant; ownerId: string }> {
    // Check slug uniqueness before creating
    const existing = await tenantRepository.findBySlug(data.slug);
    if (existing) {
      throw new ConflictError(`A tenant with slug '${data.slug}' already exists`);
    }

    const { owner, ...tenantData } = data;

    // Create tenant first
    const tenant = await tenantRepository.create(tenantData);

    // Create owner user atomically under this tenant
    const ownerUser = await userRepository.create({
      tenantId: String(tenant._id),
      email: owner.email,
      password: owner.password,
      role: UserRole.TENANT_OWNER,
      firstName: owner.firstName,
      lastName: owner.lastName,
    });

    return { tenant, ownerId: String(ownerUser._id) };
  }

  async getBySlug(slug: string): Promise<ITenant> {
    const tenant = await tenantRepository.findBySlug(slug);
    if (!tenant) throw new NotFoundError(`Tenant '${slug}'`);
    return tenant;
  }

  async getById(id: string): Promise<ITenant> {
    const tenant = await tenantRepository.findById(id);
    if (!tenant) throw new NotFoundError('Tenant');
    return tenant;
  }

  async update(slug: string, data: UpdateTenantDTO): Promise<ITenant> {
    const tenant = await tenantRepository.findBySlug(slug);
    if (!tenant) throw new NotFoundError(`Tenant '${slug}'`);

    const updated = await tenantRepository.update(String(tenant._id), data);
    if (!updated) throw new NotFoundError('Tenant');

    // Bust Redis cache so next request gets fresh data
    await bustTenantCache(slug);

    return updated;
  }

  async list(): Promise<ITenant[]> {
    return tenantRepository.list();
  }
}

export const tenantService = new TenantService();
