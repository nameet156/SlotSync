import { Request, Response } from 'express';
import mongoose from 'mongoose';
import { env } from '../config/env';
import { redisClient } from '../lib/redis';
import { asyncHandler } from '../utils/asyncHandler';

export const getHealth = asyncHandler(async (req: Request, res: Response) => {
  const response = {
    status: 'ok',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    environment: env.NODE_ENV,
    mongodb: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
    redis: (redisClient && redisClient.status === 'ready') ? 'connected' : 'disconnected'
  };

  res.status(200).json(response);
});
