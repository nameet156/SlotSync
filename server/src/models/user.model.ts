import mongoose, { Document, Schema, Model, Types } from 'mongoose';
import { UserRole } from '../types/roles.js';

export interface IUser extends Document {
  _id: Types.ObjectId;
  tenantId?: Types.ObjectId;   // null/undefined only for SuperAdmin
  email: string;
  passwordHash: string;
  role: UserRole;
  firstName: string;
  lastName: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    tenantId: {
      type: Schema.Types.ObjectId,
      ref: 'Tenant',
      default: null,
      // Required for all non-superadmin users — enforced in service layer
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Invalid email format'],
    },
    passwordHash: {
      type: String,
      required: true,
      select: false, // Never returned in queries by default
    },
    role: {
      type: String,
      enum: Object.values(UserRole),
      required: true,
    },
    firstName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 50,
    },
    lastName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 50,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: (_doc, ret: Record<string, unknown>) => {
        delete ret.passwordHash; // Extra safety — never leak hash
        return ret;
      },
    },
  },
);

// Compound unique index: same email can exist in different tenants
userSchema.index({ tenantId: 1, email: 1 }, { unique: true });
// Index for fast tenant-scoped user listing
userSchema.index({ tenantId: 1, role: 1 });

export const User: Model<IUser> = mongoose.model<IUser>('User', userSchema);
