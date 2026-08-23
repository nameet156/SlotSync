import mongoose, { Document, Schema, Model, Types } from 'mongoose';

export interface IStaffMember extends Document {
  _id: Types.ObjectId;
  tenantId: Types.ObjectId;
  /**
   * References the User document with role=STAFF.
   * StaffMember is the *scheduling profile* for a Staff user — separate from
   * the User document so scheduling concerns don't bleed into auth/identity.
   */
  userId: Types.ObjectId;
  /** Services this staff member is qualified to perform */
  serviceIds: Types.ObjectId[];
  bio?: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const staffMemberSchema = new Schema<IStaffMember>(
  {
    tenantId: {
      type: Schema.Types.ObjectId,
      ref: 'Tenant',
      required: true,
      index: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    serviceIds: [{ type: Schema.Types.ObjectId, ref: 'Service' }],
    bio: { type: String, trim: true, maxlength: 500 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } },
);

// One StaffMember profile per user per tenant
staffMemberSchema.index({ tenantId: 1, userId: 1 }, { unique: true });
// Query: which staff can perform a given service?
staffMemberSchema.index({ tenantId: 1, serviceIds: 1 });
// Query: list active staff for a tenant
staffMemberSchema.index({ tenantId: 1, isActive: 1 });

export const StaffMember: Model<IStaffMember> = mongoose.model<IStaffMember>(
  'StaffMember',
  staffMemberSchema,
);
