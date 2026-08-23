import mongoose, { Document, Schema, Model, Types } from 'mongoose';

/** A recurring time window on a specific day of the week */
export interface IWeeklySlot {
  dayOfWeek: 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0=Sunday, 6=Saturday
  /**
   * Start/end times in 24h HH:MM format, interpreted in the staff member's
   * configured timezone. Stored as strings (not UTC) because this represents
   * a recurring human intent: "I'm available at 9am every Monday."
   * Converting to UTC at storage time would corrupt schedules during DST
   * transitions. The booking engine converts to UTC at slot-generation time.
   */
  startTime: string;
  endTime: string;
}

/** A one-off date override — either a day off or custom hours */
export interface IException {
  /** ISO date: YYYY-MM-DD. Day-granular — no time component on the key */
  date: string;
  /** false = day off entirely, true = available with custom hours */
  isAvailable: boolean;
  startTime?: string;
  endTime?: string;
  reason?: string;
}

export interface IAvailability extends Document {
  _id: Types.ObjectId;
  tenantId: Types.ObjectId;
  staffMemberId: Types.ObjectId;
  /**
   * IANA timezone (e.g. "America/New_York").
   * All times in weeklySchedule and exceptions are expressed in this timezone.
   */
  timezone: string;
  weeklySchedule: IWeeklySlot[];
  exceptions: IException[];
  createdAt: Date;
  updatedAt: Date;
}

const weeklySlotSchema = new Schema<IWeeklySlot>(
  {
    dayOfWeek: { type: Number, required: true, min: 0, max: 6 },
    startTime: { type: String, required: true, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
    endTime: { type: String, required: true, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
  },
  { _id: false },
);

const exceptionSchema = new Schema<IException>(
  {
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    isAvailable: { type: Boolean, required: true },
    startTime: { type: String, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
    endTime: { type: String, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
    reason: { type: String, trim: true, maxlength: 200 },
  },
  { _id: false },
);

const availabilitySchema = new Schema<IAvailability>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true },
    staffMemberId: { type: Schema.Types.ObjectId, ref: 'StaffMember', required: true },
    timezone: { type: String, required: true, default: 'UTC' },
    weeklySchedule: [weeklySlotSchema],
    exceptions: [exceptionSchema],
  },
  { timestamps: true },
);

// 1:1 — one availability document per staff member per tenant
availabilitySchema.index({ tenantId: 1, staffMemberId: 1 }, { unique: true });

export const Availability: Model<IAvailability> = mongoose.model<IAvailability>(
  'Availability',
  availabilitySchema,
);
