import mongoose from 'mongoose';
import { env } from '../config/env';
import { logger } from './logger';

export const connectDB = async () => {
  try {
    if (env.NODE_ENV === 'production' && env.LOG_LEVEL === 'debug') {
      mongoose.set('debug', true);
    }
    
    mongoose.connection.on('connected', () => logger.info('MongoDB connected'));
    mongoose.connection.on('error', (err) => logger.error({ err }, 'MongoDB connection error'));
    mongoose.connection.on('disconnected', () => logger.warn('MongoDB disconnected'));

    await mongoose.connect(env.MONGODB_URI);
  } catch (error) {
    logger.error({ error }, 'Failed to connect to MongoDB');
    throw error;
  }
};

export const disconnectDB = async () => {
  await mongoose.disconnect();
};
