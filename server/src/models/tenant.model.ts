import mongoose, { Document, Schema, Model } from 'mongoose';

export interface ITenant extends Document {
  name: string;
  slug: string;
  timezone: string;
  plan: 'free' | 'pro' | 'enterprise';
  isActive: boolean;
  allowedOrigins: string[];
  createdAt: Date;
  updatedAt: Date;
}

const tenantSchema = new Schema<ITenant>(
  {
    name: {
      type: String,
      required: [true, 'Tenant name is required'],
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    slug: {
      type: String,
      required: [true, 'Tenant slug is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[a-z0-9-]+$/, 'Slug must only contain lowercase letters, numbers, and hyphens'],
      minlength: 2,
      maxlength: 50,
    },
    timezone: {
      type: String,
      required: [true, 'Timezone is required'],
      default: 'UTC',
    },
    plan: {
      type: String,
      enum: ['free', 'pro', 'enterprise'],
      default: 'free',
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    allowedOrigins: [{ type: String }],
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  },
);

export const Tenant: Model<ITenant> = mongoose.model<ITenant>('Tenant', tenantSchema);
