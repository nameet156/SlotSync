import { Request, Response } from 'express';
import { tenantService } from '../services/tenant.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const createTenant = asyncHandler(async (req: Request, res: Response) => {
  const result = await tenantService.create(req.body);
  res.status(201).json({ status: 'success', data: result });
});

export const listTenants = asyncHandler(async (_req: Request, res: Response) => {
  const tenants = await tenantService.list();
  res.status(200).json({ status: 'success', data: { tenants } });
});

export const getTenant = asyncHandler(async (req: Request, res: Response) => {
  const tenant = await tenantService.getBySlug(req.params.slug as string);
  res.status(200).json({ status: 'success', data: { tenant } });
});

export const updateTenant = asyncHandler(async (req: Request, res: Response) => {
  const tenant = await tenantService.update(req.params.slug as string, req.body);
  res.status(200).json({ status: 'success', data: { tenant } });
});
