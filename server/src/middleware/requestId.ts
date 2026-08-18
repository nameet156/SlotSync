import { Request, Response, NextFunction } from 'express';
import { randomUUID } from 'crypto';

export const requestIdMiddleware = (req: Request, res: Response, next: NextFunction) => {
  const reqId = req.headers['x-request-id'] as string || randomUUID();
  req.requestId = reqId;
  res.setHeader('X-Request-Id', reqId);
  next();
};
