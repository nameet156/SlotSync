import { Request, Response } from 'express';
import { bookingService } from '../services/booking.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ForbiddenError } from '../errors/index.js';

function requireTenantId(req: Request): string {
  if (!req.tenantId) throw new ForbiddenError('Tenant context required (X-Tenant-Slug header)');
  return req.tenantId;
}

export const getAvailableSlots = asyncHandler(async (req: Request, res: Response) => {
  const slots = await bookingService.getAvailableSlots(requireTenantId(req), req.query as never);
  res.status(200).json({ status: 'success', data: { slots } });
});

export const createBooking = asyncHandler(async (req: Request, res: Response) => {
  const tenantId = requireTenantId(req);
  const customerId = req.user?.id;
  const booking = await bookingService.createBooking(tenantId, req.body, customerId);
  res.status(201).json({ status: 'success', data: { booking } });
});

export const listBookings = asyncHandler(async (req: Request, res: Response) => {
  const tenantId = requireTenantId(req);
  const result = await bookingService.listBookings(tenantId, req.query as never);
  res.status(200).json({ status: 'success', data: result });
});

export const getBooking = asyncHandler(async (req: Request, res: Response) => {
  const booking = await bookingService.getBooking(requireTenantId(req), req.params.id as string);
  res.status(200).json({ status: 'success', data: { booking } });
});

export const updateBookingStatus = asyncHandler(async (req: Request, res: Response) => {
  const { status, cancellationReason } = req.body;
  const booking = await bookingService.transitionStatus(
    requireTenantId(req),
    req.params.id as string,
    status,
    cancellationReason,
  );
  res.status(200).json({ status: 'success', data: { booking } });
});
