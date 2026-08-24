import { DateTime } from 'luxon';
import { bookingRepository } from '../repositories/booking.repository.js';
import { serviceRepository } from '../repositories/service.repository.js';
import { staffMemberRepository } from '../repositories/staffMember.repository.js';
import { availabilityRepository } from '../repositories/availability.repository.js';
import { NotFoundError, ValidationError } from '../errors/index.js';
import { computeAvailableSlots, SlotWindow } from '../lib/slotEngine.js';
import { BOOKING_STATUS_TRANSITIONS, BookingStatus } from '../models/booking.model.js';
import type { IBooking } from '../models/booking.model.js';
import type { CreateBookingDTO, ListBookingsQuery, GetSlotsQuery } from '../schemas/booking.schema.js';
import { notificationService } from './notification.service.js';

export class BookingService {
  /**
   * Return available slots for a given staff+service+date range.
   * Public — no auth required.
   */
  async getAvailableSlots(tenantId: string, query: GetSlotsQuery): Promise<SlotWindow[]> {
    const [staff, service, availability] = await Promise.all([
      staffMemberRepository.findById(tenantId, query.staffMemberId),
      serviceRepository.findById(tenantId, query.serviceId),
      availabilityRepository.findByStaffMember(tenantId, query.staffMemberId),
    ]);

    if (!staff || !staff.isActive) throw new NotFoundError('Staff member');
    if (!service || !service.isActive) throw new NotFoundError('Service');
    if (!availability) throw new NotFoundError('Availability record for this staff member');

    // Verify this staff member can actually perform this service
    if (!staff.serviceIds.some((id) => String(id) === query.serviceId)) {
      throw new ValidationError('This staff member does not perform the requested service', []);
    }

    const dateFrom = DateTime.fromISO(query.from, { zone: 'utc' });
    const dateTo = DateTime.fromISO(query.to, { zone: 'utc' });

    // Load existing bookings in the range to exclude occupied slots
    const existingBookings = await bookingRepository.findInRange(
      tenantId,
      query.staffMemberId,
      dateFrom.toJSDate(),
      dateTo.endOf('day').toJSDate(),
    );

    return computeAvailableSlots({
      availability,
      durationMinutes: service.durationMinutes,
      dateFrom,
      dateTo,
      existingBookings,
    });
  }

  /**
   * Create a booking.
   *
   * Validates that slotStartUTC falls within an actually available slot (prevent
   * booking arbitrary times that aren't in the schedule), then delegates to the
   * repository which uses the unique compound index as the final concurrency guard.
   *
   * Status defaults to CONFIRMED — simpler for demo purposes.
   */
  async createBooking(
    tenantId: string,
    dto: CreateBookingDTO,
    customerId?: string,
  ): Promise<IBooking> {
    const [staff, service, availability] = await Promise.all([
      staffMemberRepository.findById(tenantId, dto.staffMemberId),
      serviceRepository.findById(tenantId, dto.serviceId),
      availabilityRepository.findByStaffMember(tenantId, dto.staffMemberId),
    ]);

    if (!staff || !staff.isActive) throw new NotFoundError('Staff member');
    if (!service || !service.isActive) throw new NotFoundError('Service');
    if (!availability) throw new NotFoundError('Availability record');

    if (!staff.serviceIds.some((id) => String(id) === dto.serviceId)) {
      throw new ValidationError('This staff member does not perform the requested service', []);
    }

    const requestedStart = DateTime.fromISO(dto.slotStartUTC, { zone: 'utc' });

    if (requestedStart <= DateTime.utc()) {
      throw new ValidationError('Cannot book a slot in the past', [
        { path: 'slotStartUTC', message: 'Slot must be in the future' },
      ]);
    }

    const slotEndUTC = requestedStart.plus({ minutes: service.durationMinutes }).toJSDate();

    // Validate the requested time falls within a genuine schedule window.
    // We intentionally do NOT factor in existing bookings here — that check
    // has a TOCTOU race (a booking could be inserted between our read and
    // our write). Instead, the unique compound index on (tenantId, staffMemberId,
    // slotStartUTC) handles the conflict atomically at the DB level (→ 409).
    //
    // We only check: is this time within any scheduled window on this day?
    const dateDay = requestedStart.startOf('day');
    const scheduleSlots = computeAvailableSlots({
      availability,
      durationMinutes: service.durationMinutes,
      dateFrom: dateDay,
      dateTo: dateDay,
      existingBookings: [], // empty — ignore existing bookings here
    });

    const isInSchedule = scheduleSlots.some(
      (s) => s.slotStartUTC.getTime() === requestedStart.toMillis(),
    );

    if (!isInSchedule) {
      throw new ValidationError('The requested time is not within this staff member\'s schedule', [
        { path: 'slotStartUTC', message: 'Slot time does not match the staff member\'s availability windows' },
      ]);
    }

    return bookingRepository.create({
      ...dto,
      tenantId,
      slotEndUTC,
      ...(customerId ? { customerId } : {}),
    }).then((booking) => {
      // Fire-and-forget — email failure must never block the booking response
      notificationService.sendBookingConfirmation(booking, service).catch(() => {});
      return booking;
    });
  }

  async getBooking(tenantId: string, id: string): Promise<IBooking> {
    const booking = await bookingRepository.findById(tenantId, id);
    if (!booking) throw new NotFoundError('Booking');
    return booking;
  }

  async listBookings(
    tenantId: string,
    query: ListBookingsQuery,
  ): Promise<{ bookings: IBooking[]; total: number; page: number; limit: number }> {
    const { bookings, total } = await bookingRepository.findByTenant(tenantId, query);
    return { bookings, total, page: query.page, limit: query.limit };
  }

  /**
   * Transition booking status, enforcing the state machine.
   * Illegal transitions (e.g. completed → cancelled) are rejected with 400.
   */
  async transitionStatus(
    tenantId: string,
    id: string,
    newStatus: BookingStatus,
    cancellationReason?: string,
  ): Promise<IBooking> {
    const booking = await bookingRepository.findById(tenantId, id);
    if (!booking) throw new NotFoundError('Booking');

    const allowedNext = BOOKING_STATUS_TRANSITIONS[booking.status];
    if (!allowedNext.includes(newStatus)) {
      throw new ValidationError(
        `Cannot transition from '${booking.status}' to '${newStatus}'`,
        [{ path: 'status', message: `Allowed transitions: [${allowedNext.join(', ')}]` }],
      );
    }

    const updated = await bookingRepository.updateStatus(
      tenantId,
      id,
      newStatus,
      cancellationReason,
    );

    // Fire cancellation email (fire-and-forget)
    if (newStatus === BookingStatus.CANCELLED && updated) {
      notificationService
        .sendCancellationNotice(updated, cancellationReason)
        .catch(() => {});
    }

    return updated!;
  }
}

export const bookingService = new BookingService();
