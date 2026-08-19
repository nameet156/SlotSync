import { Request, Response, NextFunction } from 'express';
import { z, ZodSchema } from 'zod';
import { ValidationError } from '../errors/index.js';

function formatZodErrors(error: z.ZodError): { path: string; message: string }[] {
  return error.errors.map((err) => ({
    path: err.path.join('.'),
    message: err.message,
  }));
}

/**
 * Validate middleware factory.
 * Schema should be a Zod object with optional 'body', 'params', 'query' keys.
 *
 * Usage:
 *   router.post('/register', validate(registerSchema), authController.register);
 *
 * The validated (and sanitized) data is written back to req.body/params/query.
 */
export const validate =
  (schema: ZodSchema) =>
  (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse({
      body: req.body,
      params: req.params,
      query: req.query,
    });

    if (!result.success) {
      next(new ValidationError('Validation failed', formatZodErrors(result.error)));
      return;
    }

    // Write sanitized data back to request
    const data = result.data as { body?: unknown; params?: unknown; query?: unknown };
    if (data.body !== undefined) req.body = data.body;
    if (data.params !== undefined) req.params = data.params as Record<string, string>;
    if (data.query !== undefined) req.query = data.query as Record<string, string>;

    next();
  };
