import { Router } from 'express';
import { authenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';
import { requireTenant } from '../middleware/resolveTenant.js';
import { validate } from '../middleware/validate.js';
import { rateLimiter } from '../middleware/rateLimiter.js';
import { idempotency } from '../middleware/idempotency.js';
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

// ─── Public endpoints ─────────────────────────────────────────────────────────

// GET /api/bookings/slots — 60 req/min per IP (generous, read-only)
router.get(
  '/slots',
  requireTenant,
  rateLimiter(60, 60, 'ip'),
  validate(getSlotsQuerySchema),
  bookingController.getAvailableSlots,
);

// POST /api/bookings — 10 req/min per IP, idempotency key support
// Idempotency: if X-Idempotency-Key is sent, duplicate requests replay the
// cached response instead of creating a second booking.
router.post(
  '/',
  requireTenant,
  rateLimiter(10, 60, 'ip'),
  idempotency(),
  validate(createBookingSchema),
  bookingController.createBooking,
);

// ─── Authenticated management endpoints ──────────────────────────────────────

router.get(
  '/',
  authenticate,
  requireTenant,
  rateLimiter(120, 60, 'user'),
  authorize(...adminRoles),
  validate(listBookingsQuerySchema),
  bookingController.listBookings,
);

router.get(
  '/:id',
  authenticate,
  requireTenant,
  rateLimiter(120, 60, 'user'),
  authorize(...adminRoles),
  validate(bookingIdParamSchema),
  bookingController.getBooking,
);

router.patch(
  '/:id/status',
  authenticate,
  requireTenant,
  rateLimiter(30, 60, 'user'),
  authorize(...adminRoles),
  validate(updateBookingStatusSchema),
  bookingController.updateBookingStatus,
);

export default router;
