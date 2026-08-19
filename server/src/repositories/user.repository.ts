import { User, IUser } from '../models/user.model.js';
import { UserRole } from '../types/roles.js';
import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';

export interface CreateUserDTO {
  tenantId: string | null;
  email: string;
  password: string;        // plain text — hashed here
  role: UserRole;
  firstName: string;
  lastName: string;
}

/**
 * UserRepository — all methods that query tenant-owned users require tenantId.
 *
 * TENANT-SCOPING RULE: tenantId is a REQUIRED first argument on every
 * query method. This makes it a compile error to accidentally do a
 * cross-tenant query. The one exception is SuperAdmin operations which
 * explicitly pass null and must be clearly labeled.
 *
 * Code review checklist item: if you add a new query method here,
 * it MUST include tenantId in the Mongoose filter object.
 */
export class UserRepository {
  /**
   * Find a user by email within a specific tenant.
   * Pass tenantId=null ONLY for SuperAdmin lookups.
   * Includes passwordHash for auth flows.
   */
  async findByEmailWithPassword(
    tenantId: string | null,
    email: string,
  ): Promise<IUser | null> {
    return User.findOne({ tenantId, email: email.toLowerCase() }).select('+passwordHash');
  }

  /**
   * Find a user by email (no password — for non-auth lookups).
   */
  async findByEmail(tenantId: string | null, email: string): Promise<IUser | null> {
    return User.findOne({ tenantId, email: email.toLowerCase() });
  }

  /**
   * Find user by ID within a specific tenant.
   * tenantId scopes the query — a valid userId from another tenant returns null.
   */
  async findById(tenantId: string | null, userId: string): Promise<IUser | null> {
    return User.findOne({ _id: userId, tenantId });
  }

  async create(data: CreateUserDTO): Promise<IUser> {
    const passwordHash = await bcrypt.hash(data.password, env.BCRYPT_ROUNDS);
    return User.create({
      tenantId: data.tenantId,
      email: data.email.toLowerCase(),
      passwordHash,
      role: data.role,
      firstName: data.firstName,
      lastName: data.lastName,
    });
  }

  async verifyPassword(user: IUser, plainPassword: string): Promise<boolean> {
    // user must have been fetched with +passwordHash
    return bcrypt.compare(plainPassword, (user as IUser & { passwordHash: string }).passwordHash);
  }

  async listByTenant(tenantId: string): Promise<IUser[]> {
    // tenantId in the filter is the explicit scope guard
    return User.find({ tenantId }).sort({ createdAt: -1 });
  }

  async updateById(tenantId: string | null, userId: string, data: Partial<IUser>): Promise<IUser | null> {
    return User.findOneAndUpdate(
      { _id: userId, tenantId },
      data,
      { new: true, runValidators: true },
    );
  }
}

export const userRepository = new UserRepository();
