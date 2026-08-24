import { Request, Response } from 'express';
import { serviceService } from '../services/service.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ForbiddenError } from '../errors/index.js';

function requireTenantId(req: Request): string {
  if (!req.tenantId) throw new ForbiddenError('Tenant context required');
  return req.tenantId;
}

export const createService = asyncHandler(async (req: Request, res: Response) => {
  const service = await serviceService.create(requireTenantId(req), req.body);
  res.status(201).json({ status: 'success', data: { service } });
});

export const listServices = asyncHandler(async (req: Request, res: Response) => {
  const tenantId = requireTenantId(req);
  const isActive = req.query.isActive !== undefined ? req.query.isActive === 'true' : undefined;
  const services = await serviceService.list(tenantId, { isActive });
  res.status(200).json({ status: 'success', data: { services } });
});

export const getService = asyncHandler(async (req: Request, res: Response) => {
  const service = await serviceService.getById(requireTenantId(req), req.params.id as string);
  res.status(200).json({ status: 'success', data: { service } });
});

export const updateService = asyncHandler(async (req: Request, res: Response) => {
  const service = await serviceService.update(requireTenantId(req), req.params.id as string, req.body);
  res.status(200).json({ status: 'success', data: { service } });
});

export const deactivateService = asyncHandler(async (req: Request, res: Response) => {
  const service = await serviceService.deactivate(requireTenantId(req), req.params.id as string);
  res.status(200).json({ status: 'success', data: { service } });
});
