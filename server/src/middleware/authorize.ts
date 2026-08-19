import { Request, Response, NextFunction } from 'express';
import { UserRole } from '../types/roles.js';
import { ForbiddenError, UnauthorizedError } from '../errors/index.js';
import { logger } from '../lib/logger.js';

/**
 * authorize middleware factory
 *
 * Checks:
 * 1. User is authenticated (req.user exists)
 * 2. User's role is in the allowed list
 * 3. User's tenantId matches the request's tenantId (CRITICAL for multi-tenancy)
 *    — SuperAdmin bypasses tenant check
 *
 * This is where cross-tenant access is blocked:
 * A TenantAdmin from Tenant A with a valid JWT CANNOT access Tenant B's endpoints.
 *
 * Usage:
 *   router.get('/', authenticate, authorize(UserRole.TENANT_ADMIN, UserRole.TENANT_OWNER), handler)
 */
export const authorize =
  (...allowedRoles: UserRole[]) =>
  (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new UnauthorizedError());
      return;
    }

    // 1. Role check
    if (!allowedRoles.includes(req.user.role as UserRole)) {
      next(new ForbiddenError('Your role does not permit this action'));
      return;
    }

    // 2. Tenant membership check
    // SuperAdmin is platform-level and can access any tenant
    if (req.user.role !== UserRole.SUPER_ADMIN) {
      if (!req.tenantId) {
        next(new ForbiddenError('Tenant context required'));
        return;
      }

      if (req.user.tenantId !== req.tenantId) {
        // Log cross-tenant attempts — they may indicate a bug or attack
        logger.warn({
          userId: req.user.id,
          userTenantId: req.user.tenantId,
          requestedTenantId: req.tenantId,
          path: req.path,
          method: req.method,
        }, 'Cross-tenant access attempt blocked');

        next(new ForbiddenError('You do not have access to this tenant'));
        return;
      }
    }

    next();
  };
