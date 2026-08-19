import { Request, Response, NextFunction } from 'express';
import { Tenant } from '../models/tenant.model.js';
import { redisClient } from '../lib/redis.js';
import { logger } from '../lib/logger.js';
import { NotFoundError, ForbiddenError } from '../errors/index.js';
import type { ITenant } from '../models/tenant.model.js';

const TENANT_CACHE_TTL = 300; // seconds
const TENANT_CACHE_PREFIX = 'tenant:slug:';

async function getTenantBySlug(slug: string): Promise<ITenant | null> {
  const cacheKey = `${TENANT_CACHE_PREFIX}${slug}`;

  // Try cache first
  if (redisClient) {
    try {
      const cached = await redisClient.get(cacheKey);
      if (cached) {
        return JSON.parse(cached) as ITenant;
      }
    } catch (err) {
      logger.warn({ err }, 'Redis cache miss (error) for tenant lookup');
    }
  }

  // DB lookup
  const tenant = await Tenant.findOne({ slug });

  // Populate cache
  if (tenant && redisClient) {
    try {
      await redisClient.set(cacheKey, JSON.stringify(tenant), 'EX', TENANT_CACHE_TTL);
    } catch (err) {
      logger.warn({ err }, 'Failed to cache tenant');
    }
  }

  return tenant;
}

/**
 * Resolves tenant from request.
 * Resolution order:
 * 1. X-Tenant-Slug header (for Postman / API testing)
 * 2. Subdomain of Host header (e.g., glamour-cuts.slotsync.io → glamour-cuts)
 *
 * This middleware is permissive: if no slug is found, it calls next() without error.
 * Routes that require a tenant context should use requireTenant() after this.
 */
export const resolveTenant = async (
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    // Check X-Tenant-Slug header first
    let slug = req.headers['x-tenant-slug'] as string | undefined;

    // Fall back to subdomain
    if (!slug) {
      const host = (req.headers.host ?? '').split(':')[0]; // strip port
      const parts = host.split('.');
      // Only treat as subdomain if:
      // - At least 3 parts (subdomain.domain.tld)
      // - First part looks like a slug (not a number, not 'localhost', not 'www')
      if (parts.length >= 3) {
        const candidate = parts[0];
        const isSlugLike = /^[a-z][a-z0-9-]+$/.test(candidate) &&
          candidate !== 'www' &&
          candidate !== 'localhost';
        if (isSlugLike) {
          slug = candidate;
        }
      }
    }

    if (!slug) {
      // No tenant context found — pass through. Routes that need it will enforce it.
      next();
      return;
    }

    const tenant = await getTenantBySlug(slug);

    if (!tenant) {
      next(new NotFoundError(`Tenant '${slug}'`));
      return;
    }

    if (!tenant.isActive) {
      next(new ForbiddenError('This tenant account is inactive'));
      return;
    }

    req.tenant = tenant;
    req.tenantId = String(tenant._id);
    next();
  } catch (err) {
    next(err);
  }
};

/**
 * Middleware that REQUIRES a tenant to be resolved.
 * Use after resolveTenant() on routes that must be tenant-scoped.
 */
export const requireTenant = (req: Request, _res: Response, next: NextFunction): void => {
  if (!req.tenantId) {
    next(new ForbiddenError('Tenant context required. Provide X-Tenant-Slug header.'));
    return;
  }
  next();
};

/**
 * Busts the Redis cache for a given tenant slug.
 * Call this after any tenant update to ensure stale data isn't served.
 */
export const bustTenantCache = async (slug: string): Promise<void> => {
  if (redisClient) {
    await redisClient.del(`${TENANT_CACHE_PREFIX}${slug}`);
  }
};
