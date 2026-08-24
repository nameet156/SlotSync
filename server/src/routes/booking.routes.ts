import { Router } from 'express';
import { authenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';
import { requireTenant } from '../middleware/resolveTenant.js';
import { validate } from '../middleware/validate.js';
import {
  createBookingSchema,
  updateBookingStatusSchema,
  listBookingsQuerySchema,
  getSlotsQuerySchema,
  bookingIdParamSchema,
} from '../schemas/booking.schema.js';
import { UserRole } from '../types/roles.js';
import * as bookingController from '../controllers/booking.controller.js';

const router = Router();

const adminRoles = [UserRole.TENANT_OWNER, UserRole.TENANT_ADMIN, UserRole.SUPER_ADMIN];

// ─── Public endpoints (no auth — customers book without an account) ───────────

// GET /api/slots — returns available time windows
// requireTenant is still needed so we know which tenant's schedule to query
router.get('/slots', requireTenant, validate(getSlotsQuerySchema), bookingController.getAvailableSlots);

// POST /api/bookings — guest booking
router.post('/', requireTenant, validate(createBookingSchema), bookingController.createBooking);

// ─── Authenticated endpoints (staff management side) ─────────────────────────

// GET /api/bookings — list all bookings for this tenant (paginated)
router.get(
  '/',
  authenticate,
  requireTenant,
  authorize(...adminRoles),
  validate(listBookingsQuerySchema),
  bookingController.listBookings,
);

// GET /api/bookings/:id
router.get(
  '/:id',
  authenticate,
  requireTenant,
  authorize(...adminRoles),
  validate(bookingIdParamSchema),
  bookingController.getBooking,
);

// PATCH /api/bookings/:id/status — status state machine
router.patch(
  '/:id/status',
  authenticate,
  requireTenant,
  authorize(...adminRoles),
  validate(updateBookingStatusSchema),
  bookingController.updateBookingStatus,
);

export default router;
