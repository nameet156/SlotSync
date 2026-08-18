import { Request, Response, NextFunction } from 'express';
import { NotFoundError } from '../errors';

export const notFoundMiddleware = (req: Request, res: Response, next: NextFunction) => {
  next(new NotFoundError(`Route ${req.originalUrl}`));
};
