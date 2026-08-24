import { Request, Response } from 'express';
import { staffMemberService } from '../services/staffMember.service.js';
import { availabilityService } from '../services/availability.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ForbiddenError } from '../errors/index.js';

function requireTenantId(req: Request): string {
  if (!req.tenantId) throw new ForbiddenError('Tenant context required');
  return req.tenantId;
}

export const createStaffMember = asyncHandler(async (req: Request, res: Response) => {
  const staffMember = await staffMemberService.create(requireTenantId(req), req.body);
  res.status(201).json({ status: 'success', data: { staffMember } });
});

export const listStaffMembers = asyncHandler(async (req: Request, res: Response) => {
  const tenantId = requireTenantId(req);
  const isActive = req.query.isActive !== undefined ? req.query.isActive === 'true' : true;
  const staffMembers = await staffMemberService.list(tenantId, { isActive });
  res.status(200).json({ status: 'success', data: { staffMembers } });
});

export const getStaffMember = asyncHandler(async (req: Request, res: Response) => {
  const staffMember = await staffMemberService.getById(requireTenantId(req), req.params.id as string);
  res.status(200).json({ status: 'success', data: { staffMember } });
});

export const updateStaffMember = asyncHandler(async (req: Request, res: Response) => {
  const staffMember = await staffMemberService.update(requireTenantId(req), req.params.id as string, req.body);
  res.status(200).json({ status: 'success', data: { staffMember } });
});

export const deactivateStaffMember = asyncHandler(async (req: Request, res: Response) => {
  const staffMember = await staffMemberService.deactivate(requireTenantId(req), req.params.id as string);
  res.status(200).json({ status: 'success', data: { staffMember } });
});

export const getStaffAvailability = asyncHandler(async (req: Request, res: Response) => {
  const availability = await availabilityService.getAvailability(requireTenantId(req), req.params.id as string);
  res.status(200).json({ status: 'success', data: { availability } });
});

export const setStaffAvailability = asyncHandler(async (req: Request, res: Response) => {
  const availability = await availabilityService.setAvailability(
    requireTenantId(req),
    req.params.id as string,
    req.body,
  );
  res.status(200).json({ status: 'success', data: { availability } });
});
