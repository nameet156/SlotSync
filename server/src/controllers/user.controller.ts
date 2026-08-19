import { Request, Response } from 'express';
import { userRepository } from '../repositories/user.repository.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ForbiddenError } from '../errors/index.js';

export const getMe = asyncHandler(async (req: Request, res: Response) => {
  // req.user is set by authenticate middleware
  const tenantId = req.user!.tenantId ?? null;
  const user = await userRepository.findById(tenantId, req.user!.id);

  res.status(200).json({ status: 'success', data: { user } });
});

export const listUsers = asyncHandler(async (req: Request, res: Response) => {
  if (!req.tenantId) throw new ForbiddenError('Tenant context required');
  const users = await userRepository.listByTenant(req.tenantId);
  res.status(200).json({ status: 'success', data: { users } });
});
