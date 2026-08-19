import { z } from 'zod';
import { Settings } from 'luxon';

// Validate IANA timezone strings using Luxon
const ianaTimezoneSchema = z.string().refine(
  (tz) => {
    try {
      // Luxon throws if the timezone is invalid
      return Settings.defaultZone.isValid || tz === 'UTC' || !!Intl.DateTimeFormat(undefined, { timeZone: tz });
    } catch {
      return false;
    }
  },
  { message: 'Invalid IANA timezone' },
);

export const createTenantSchema = z.object({
  body: z.object({
    name: z.string().min(2).max(100).trim(),
    slug: z
      .string()
      .min(2)
      .max(50)
      .regex(/^[a-z0-9-]+$/, 'Slug must only contain lowercase letters, numbers, and hyphens'),
    timezone: ianaTimezoneSchema,
    plan: z.enum(['free', 'pro', 'enterprise']).default('free'),
    // Owner details — creates the first TenantOwner user atomically
    owner: z.object({
      email: z.string().email(),
      password: z.string().min(8).max(72),
      firstName: z.string().min(1).max(50),
      lastName: z.string().min(1).max(50),
    }),
  }),
});

export const updateTenantSchema = z.object({
  body: z.object({
    name: z.string().min(2).max(100).trim().optional(),
    timezone: ianaTimezoneSchema.optional(),
    plan: z.enum(['free', 'pro', 'enterprise']).optional(),
    isActive: z.boolean().optional(),
    allowedOrigins: z.array(z.string().url()).optional(),
  }),
  params: z.object({
    slug: z.string(),
  }),
});

export type CreateTenantDTO = z.infer<typeof createTenantSchema>['body'];
export type UpdateTenantDTO = z.infer<typeof updateTenantSchema>['body'];
