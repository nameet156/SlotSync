import mongoose, { Document, Schema, Model, Types } from 'mongoose';

export enum BookingStatus {
  PENDING = 'pending',
  CONFIRMED = 'confirmed',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
  NO_SHOW = 'no_show',
}

/**
 * Valid status transitions enforced at the service layer.
 * Terminal states (completed, cancelled, no_show) have no outgoing edges.
 */
export const BOOKING_STATUS_TRANSITIONS: Record<BookingStatus, BookingStatus[]> = {
  [BookingStatus.PENDING]: [BookingStatus.CONFIRMED, BookingStatus.CANCELLED],
  [BookingStatus.CONFIRMED]: [BookingStatus.COMPLETED, BookingStatus.CANCELLED, BookingStatus.NO_SHOW],
  [BookingStatus.COMPLETED]: [],
  [BookingStatus.CANCELLED]: [],
  [BookingStatus.NO_SHOW]: [],
};

export interface IBooking extends Document {
  _id: Types.ObjectId;
  tenantId: Types.ObjectId;
  serviceId: Types.ObjectId;
  staffMemberId: Types.ObjectId;
  /** null for guest bookings — customers can book without an account */
  customerId?: Types.ObjectId;
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  /**
   * Slot times stored in UTC.
   * The slot engine converts from the staff's local timezone at compute time;
   * we only store UTC here so queries and comparisons are unambiguous.
   */
  slotStartUTC: Date;
  slotEndUTC: Date;
  status: BookingStatus;
  notes?: string;
  cancellationReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

const bookingSchema = new Schema<IBooking>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true },
    serviceId: { type: Schema.Types.ObjectId, ref: 'Service', required: true },
    staffMemberId: { type: Schema.Types.ObjectId, ref: 'StaffMember', required: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'User' },
    customerName: { type: String, required: true, trim: true, maxlength: 100 },
    customerEmail: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Invalid email address'],
    },
    customerPhone: { type: String, trim: true, maxlength: 30 },
    slotStartUTC: { type: Date, required: true },
    slotEndUTC: { type: Date, required: true },
    status: {
      type: String,
      enum: Object.values(BookingStatus),
      default: BookingStatus.CONFIRMED,
    },
    notes: { type: String, trim: true, maxlength: 500 },
    cancellationReason: { type: String, trim: true, maxlength: 500 },
  },
  { timestamps: true },
);

/**
 * THE concurrency guarantee index.
 *
 * A unique compound index on (tenantId, staffMemberId, slotStartUTC) makes
 * double-booking physically impossible at the database level. If two concurrent
 * requests race to book the same slot, MongoDB serializes them internally and
 * the second write fails with error code 11000 (duplicate key), which the
 * repository maps to a 409 ConflictError. No application-level locking needed.
 *
 * See ADR-005 for the full rationale.
 */
bookingSchema.index(
  { tenantId: 1, staffMemberId: 1, slotStartUTC: 1 },
  { unique: true },
);

// Supporting indexes for common query patterns
bookingSchema.index({ tenantId: 1, status: 1, slotStartUTC: 1 });
bookingSchema.index({ tenantId: 1, staffMemberId: 1, slotStartUTC: 1, slotEndUTC: 1 });
bookingSchema.index({ tenantId: 1, customerEmail: 1, slotStartUTC: -1 });

export const Booking: Model<IBooking> = mongoose.model<IBooking>('Booking', bookingSchema);
