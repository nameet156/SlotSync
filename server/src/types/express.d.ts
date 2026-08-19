import type { ITenant } from '../models/tenant.model.js';

export enum UserRole {
  SUPER_ADMIN = 'superadmin',
  TENANT_OWNER = 'tenant_owner',
  TENANT_ADMIN = 'tenant_admin',
  STAFF = 'staff',
  CUSTOMER = 'customer',
}

declare global {
  namespace Express {
    interface Request {
      requestId: string;
      tenantId?: string;
      tenant?: ITenant;
      user?: {
        id: string;
        role: UserRole;
        tenantId?: string;
      };
    }
  }
}
