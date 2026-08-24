import { Request, Response, NextFunction } from 'express';
import { AppError, ValidationError, ConflictError } from '../errors/index.js';
import { ZodError } from 'zod';
import mongoose from 'mongoose';
import { logger } from '../lib/logger.js';
import { env } from '../config/env.js';

export const errorHandler = (err: any, req: Request, res: Response, _next: NextFunction) => {
  let error = err;

  // Mongoose Validation Error
  if (err instanceof mongoose.Error.ValidationError) {
    const errors = Object.values(err.errors).map(el => ({
      path: el.path,
      message: el.message
    }));
    error = new ValidationError('Invalid input data', errors);
  }

  // Zod Error
  if (err instanceof ZodError) {
    const errors = err.errors.map(el => ({
      path: el.path.join('.'),
      message: el.message
    }));
    error = new ValidationError('Invalid input data', errors);
  }

  // MongoDB Duplicate Key Error
  if (err.code === 11000) {
    const message = `Duplicate field value: ${Object.keys(err.keyValue).join(', ')}`;
    error = new ConflictError(message);
  }

  // Ensure it's an AppError
  if (!(error instanceof AppError)) {
    logger.error({ err, reqId: req.requestId }, 'Unhandled error');
    
    return res.status(500).json({
      status: 'error',
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Something went wrong',
      ...(env.NODE_ENV === 'development' && { stack: err.stack })
    });
  }

  // Handle Operational AppErrors
  if (error.statusCode >= 500) {
    logger.error({ err: error, reqId: req.requestId }, 'Server Error');
  } else {
    logger.info({ err: error, reqId: req.requestId }, 'Client Error');
  }

  return res.status(error.statusCode).json({
    status: 'error',
    code: error.code,
    message: error.message,
    ...(error instanceof ValidationError && error.errors ? { errors: error.errors } : {})
  });
};
