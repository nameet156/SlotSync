import { Booking, IBooking, BookingStatus } from '../models/booking.model.js';
import { ConflictError } from '../errors/index.js';
import type { CreateBookingDTO } from '../schemas/booking.schema.js';

interface BookingFilter {
  status?: BookingStatus;
  staffMemberId?: string;
  from?: string;
  to?: string;
  page: number;
  limit: number;
}

export class BookingRepository {
  async findById(tenantId: string, id: string): Promise<IBooking | null> {
    return Booking.findOne({ _id: id, tenantId });
  }

  /**
   * Find all bookings for a staff member in a date range.
   * Used by the slot engine to exclude taken slots.
   * Only considers pending + confirmed bookings as blockers.
   */
  async findInRange(
    tenantId: string,
    staffMemberId: string,
    from: Date,
    to: Date,
  ): Promise<IBooking[]> {
    return Booking.find({
      tenantId,
      staffMemberId,
      status: { $in: [BookingStatus.PENDING, BookingStatus.CONFIRMED] },
      slotStartUTC: { $gte: from },
      slotEndUTC: { $lte: to },
    });
  }

  async findByTenant(
    tenantId: string,
    filter: BookingFilter,
  ): Promise<{ bookings: IBooking[]; total: number }> {
    const query: Record<string, unknown> = { tenantId };

    if (filter.status) query.status = filter.status;
    if (filter.staffMemberId) query.staffMemberId = filter.staffMemberId;
    if (filter.from || filter.to) {
      query.slotStartUTC = {};
      if (filter.from) (query.slotStartUTC as Record<string, unknown>).$gte = new Date(filter.from);
      if (filter.to) (query.slotStartUTC as Record<string, unknown>).$lte = new Date(`${filter.to}T23:59:59Z`);
    }

    const skip = (filter.page - 1) * filter.limit;
    const [bookings, total] = await Promise.all([
      Booking.find(query).sort({ slotStartUTC: 1 }).skip(skip).limit(filter.limit),
      Booking.countDocuments(query),
    ]);

    return { bookings, total };
  }

  /**
   * Create a booking.
   *
   * The unique compound index on (tenantId, staffMemberId, slotStartUTC) is the
   * concurrency guarantee. If two requests race, MongoDB serialises them and
   * the second write fails with error code 11000. We catch that here and rethrow
   * as a ConflictError (HTTP 409) so the API surface is clean.
   *
   * This eliminates the TOCTOU race that a check-then-insert approach would have.
   * See ADR-005.
   */
  async create(
    data: CreateBookingDTO & {
      tenantId: string;
      slotEndUTC: Date;
      customerId?: string;
    },
  ): Promise<IBooking> {
    try {
      return await Booking.create({
        ...data,
        slotStartUTC: new Date(data.slotStartUTC),
      });
    } catch (err: unknown) {
      if ((err as { code?: number }).code === 11000) {
        throw new ConflictError('This time slot is no longer available');
      }
      throw err;
    }
  }

  async updateStatus(
    tenantId: string,
    id: string,
    status: BookingStatus,
    cancellationReason?: string,
  ): Promise<IBooking | null> {
    const update: Record<string, unknown> = { status };
    if (cancellationReason) update.cancellationReason = cancellationReason;
    return Booking.findOneAndUpdate({ _id: id, tenantId }, update, { new: true });
  }
}

export const bookingRepository = new BookingRepository();
