import { z } from 'zod';

const mongoId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid ID format');

export const createStaffMemberSchema = z.object({
  body: z.object({
    userId: mongoId,
    serviceIds: z.array(mongoId).min(1, 'At least one service must be assigned'),
    bio: z.string().max(500).trim().optional(),
  }),
});

export const updateStaffMemberSchema = z.object({
  params: z.object({ id: mongoId }),
  body: z.object({
    serviceIds: z.array(mongoId).min(1).optional(),
    bio: z.string().max(500).trim().optional(),
    isActive: z.boolean().optional(),
  }),
});

export const staffIdParamSchema = z.object({
  params: z.object({ id: mongoId }),
});

export type CreateStaffMemberDTO = z.infer<typeof createStaffMemberSchema>['body'];
export type UpdateStaffMemberDTO = z.infer<typeof updateStaffMemberSchema>['body'];
