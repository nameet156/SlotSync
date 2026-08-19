import { z } from 'zod';
import { UserRole } from '../types/roles.js';

export const registerSchema = z.object({
  body: z.object({
    email: z.string().email('Invalid email address'),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(72, 'Password too long'), // 72 is bcrypt max effective length
    firstName: z.string().min(1).max(50).trim(),
    lastName: z.string().min(1).max(50).trim(),
    tenantSlug: z.string().min(1, 'Tenant slug is required'),
    role: z
      .enum([UserRole.TENANT_OWNER, UserRole.STAFF, UserRole.CUSTOMER])
      .default(UserRole.CUSTOMER),
  }),
});

export const loginSchema = z.object({
  body: z.object({
    email: z.string().email('Invalid email address'),
    password: z.string().min(1, 'Password is required'),
    tenantSlug: z.string().min(1, 'Tenant slug is required'),
  }),
});

export const refreshSchema = z.object({
  body: z.object({
    refreshToken: z.string().min(1, 'Refresh token is required'),
  }),
});

export type RegisterDTO = z.infer<typeof registerSchema>['body'];
export type LoginDTO = z.infer<typeof loginSchema>['body'];
export type RefreshDTO = z.infer<typeof refreshSchema>['body'];
