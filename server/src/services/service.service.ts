import { serviceRepository } from '../repositories/service.repository.js';
import { ConflictError, NotFoundError } from '../errors/index.js';
import type { IService } from '../models/service.model.js';
import type { CreateServiceDTO, UpdateServiceDTO } from '../schemas/service.schema.js';

export class ServiceService {
  async create(tenantId: string, data: CreateServiceDTO): Promise<IService> {
    const existing = await serviceRepository.findByName(tenantId, data.name);
    if (existing) {
      throw new ConflictError(`A service named '${data.name}' already exists in this tenant`);
    }
    return serviceRepository.create({ ...data, tenantId });
  }

  async list(tenantId: string, filter: { isActive?: boolean } = {}): Promise<IService[]> {
    return serviceRepository.findAll(tenantId, filter);
  }

  async getById(tenantId: string, id: string): Promise<IService> {
    const service = await serviceRepository.findById(tenantId, id);
    // Return 404 even if service exists in another tenant — don't leak existence
    if (!service) throw new NotFoundError('Service');
    return service;
  }

  async update(tenantId: string, id: string, data: UpdateServiceDTO): Promise<IService> {
    if (data.name) {
      const existing = await serviceRepository.findByName(tenantId, data.name);
      if (existing && String(existing._id) !== id) {
        throw new ConflictError(`A service named '${data.name}' already exists in this tenant`);
      }
    }
    const updated = await serviceRepository.update(tenantId, id, data);
    if (!updated) throw new NotFoundError('Service');
    return updated;
  }

  /**
   * Soft delete — sets isActive=false rather than removing the document.
   * Hard deletion would break booking history integrity (bookings reference services).
   */
  async deactivate(tenantId: string, id: string): Promise<IService> {
    const updated = await serviceRepository.update(tenantId, id, { isActive: false });
    if (!updated) throw new NotFoundError('Service');
    return updated;
  }
}

export const serviceService = new ServiceService();
