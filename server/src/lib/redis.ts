import { Redis } from 'ioredis';
import { env } from '../config/env.js';
import { logger } from './logger.js';

export let redisClient: Redis | null = null;

export const connectRedis = async () => {
  if (!env.REDIS_URL) {
    logger.warn('REDIS_URL is not set. Skipping Redis connection.');
    return;
  }

  redisClient = new Redis(env.REDIS_URL, {
    lazyConnect: true,
  });

  redisClient.on('connect', () => logger.info('Redis connected'));
  redisClient.on('error', (err: Error) => logger.error({ err }, 'Redis connection error'));
  redisClient.on('close', () => logger.warn('Redis connection closed'));

  try {
    await redisClient.connect();
  } catch (error) {
    logger.error({ error }, 'Failed to connect to Redis');
    throw error;
  }
};

export const disconnectRedis = async () => {
  if (redisClient) {
    await redisClient.quit();
  }
};
