import mongoose, { Document, Schema, Model, Types } from 'mongoose';

export interface IService extends Document {
  _id: Types.ObjectId;
  tenantId: Types.ObjectId;
  name: string;
  description?: string;
  durationMinutes: number;
  /**
   * Price stored in the smallest currency unit (cents/paise) to avoid
   * floating-point arithmetic errors. E.g. $15.00 is stored as 1500.
   * Same convention as Stripe and most payment processors.
   */
  price: number;
  currency: string;
  isActive: boolean;
  color?: string;
  createdAt: Date;
  updatedAt: Date;
}

const serviceSchema = new Schema<IService>(
  {
    tenantId: {
      type: Schema.Types.ObjectId,
      ref: 'Tenant',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: [true, 'Service name is required'],
      trim: true,
      minlength: 1,
      maxlength: 100,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    durationMinutes: {
      type: Number,
      required: [true, 'Duration is required'],
      min: [5, 'Minimum duration is 5 minutes'],
      max: [480, 'Maximum duration is 480 minutes (8 hours)'],
    },
    price: {
      type: Number,
      required: true,
      min: [0, 'Price cannot be negative'],
      validate: {
        validator: Number.isInteger,
        message: 'Price must be an integer (smallest currency unit, e.g. cents)',
      },
    },
    currency: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      default: 'USD',
      match: [/^[A-Z]{3}$/, 'Currency must be a valid ISO 4217 code'],
    },
    isActive: { type: Boolean, default: true },
    color: {
      type: String,
      match: [/^#[0-9A-Fa-f]{6}$/, 'Color must be a valid hex code (e.g. #FF5733)'],
    },
  },
  { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } },
);

// Service name must be unique within a tenant
serviceSchema.index({ tenantId: 1, name: 1 }, { unique: true });

export const Service: Model<IService> = mongoose.model<IService>('Service', serviceSchema);
