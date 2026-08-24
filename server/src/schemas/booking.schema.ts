import { z } from 'zod';
import { BookingStatus } from '../models/booking.model.js';

const mongoId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid ID format');

export const createBookingSchema = z.object({
  body: z.object({
    serviceId: mongoId,
    staffMemberId: mongoId,
    /** ISO 8601 UTC datetime string, e.g. "2025-09-15T14:00:00.000Z" */
    slotStartUTC: z
      .string()
      .datetime({ message: 'slotStartUTC must be a valid ISO 8601 UTC datetime' }),
    customerName: z.string().min(1).max(100).trim(),
    customerEmail: z.string().email('Invalid customer email').toLowerCase(),
    customerPhone: z.string().max(30).trim().optional(),
    notes: z.string().max(500).trim().optional(),
  }),
});

export const updateBookingStatusSchema = z.object({
  params: z.object({ id: mongoId }),
  body: z.object({
    status: z.nativeEnum(BookingStatus),
    cancellationReason: z.string().max(500).trim().optional(),
  }),
});

export const listBookingsQuerySchema = z.object({
  query: z.object({
    status: z.nativeEnum(BookingStatus).optional(),
    staffMemberId: mongoId.optional(),
    from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  }),
});

export const getSlotsQuerySchema = z.object({
  query: z.object({
    staffMemberId: mongoId,
    serviceId: mongoId,
    from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'from must be YYYY-MM-DD'),
    to: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'to must be YYYY-MM-DD'),
  }).refine((q) => {
    const diff = new Date(q.to).getTime() - new Date(q.from).getTime();
    return diff >= 0 && diff <= 60 * 24 * 60 * 60 * 1000; // max 60 days
  }, { message: 'Date range must be between 0 and 60 days' }),
});

export const bookingIdParamSchema = z.object({
  params: z.object({ id: mongoId }),
});

export type CreateBookingDTO = z.infer<typeof createBookingSchema>['body'];
export type UpdateBookingStatusDTO = z.infer<typeof updateBookingStatusSchema>['body'];
export type ListBookingsQuery = z.infer<typeof listBookingsQuerySchema>['query'];
export type GetSlotsQuery = z.infer<typeof getSlotsQuerySchema>['query'];
