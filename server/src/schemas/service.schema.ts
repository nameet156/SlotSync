import { z } from 'zod';

const mongoId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid ID format');

export const createServiceSchema = z.object({
  body: z.object({
    name: z.string().min(1).max(100).trim(),
    description: z.string().max(500).trim().optional(),
    durationMinutes: z
      .number()
      .int('Duration must be a whole number of minutes')
      .min(5)
      .max(480)
      .refine((n) => n % 5 === 0, { message: 'Duration must be a multiple of 5 minutes' }),
    price: z
      .number()
      .int('Price must be an integer (smallest currency unit, e.g. cents)')
      .min(0, 'Price cannot be negative'),
    currency: z.string().length(3).toUpperCase().default('USD'),
    isActive: z.boolean().default(true),
    color: z
      .string()
      .regex(/^#[0-9A-Fa-f]{6}$/, 'Color must be a valid hex code')
      .optional(),
  }),
});

export const updateServiceSchema = z.object({
  params: z.object({ id: mongoId }),
  body: z.object({
    name: z.string().min(1).max(100).trim().optional(),
    description: z.string().max(500).trim().optional(),
    durationMinutes: z
      .number()
      .int()
      .min(5)
      .max(480)
      .refine((n) => n % 5 === 0)
      .optional(),
    price: z.number().int().min(0).optional(),
    currency: z.string().length(3).toUpperCase().optional(),
    isActive: z.boolean().optional(),
    color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
  }),
});

export const serviceIdParamSchema = z.object({
  params: z.object({ id: mongoId }),
});

export type CreateServiceDTO = z.infer<typeof createServiceSchema>['body'];
export type UpdateServiceDTO = z.infer<typeof updateServiceSchema>['body'];
