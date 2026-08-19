import { Request, Response, NextFunction } from 'express';
import { verifyAccessToken } from '../lib/jwt.js';
import { UnauthorizedError } from '../errors/index.js';

/**
 * authenticate middleware
 *
 * Verifies the JWT access token from the Authorization header.
 * Attaches req.user = { id, role, tenantId } on success.
 *
 * Does NOT check tenant membership — that is authorize()'s job.
 * Separation of concerns: authentication != authorization.
 */
export const authenticate = (req: Request, _res: Response, next: NextFunction): void => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedError('Authentication required. Provide a Bearer token.');
    }

    const token = authHeader.slice(7); // Remove 'Bearer ' prefix
    const payload = verifyAccessToken(token);

    req.user = {
      id: payload.sub,
      role: payload.role,
      tenantId: payload.tenantId ?? undefined,
    };

    next();
  } catch (err) {
    next(err);
  }
};
