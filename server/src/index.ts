import { env } from './config/env';
import { logger } from './lib/logger';
import { connectDB, disconnectDB } from './lib/db';
import { connectRedis, disconnectRedis } from './lib/redis';
import { createApp } from './app';

const main = async () => {
  try {
    await connectDB();
    await connectRedis();

    const app = createApp();

    const server = app.listen(env.PORT, () => {
      logger.info(`Server running on port ${env.PORT} in ${env.NODE_ENV} mode`);
    });

    const gracefulShutdown = async (signal: string) => {
      logger.info(`${signal} received. Shutting down...`);
      
      server.close(async (err) => {
        if (err) {
          logger.error({ err }, 'Error closing server');
        } else {
          logger.info('HTTP server closed');
        }

        try {
          await disconnectDB();
          await disconnectRedis();
          process.exit(0);
        } catch (error) {
          logger.error({ error }, 'Error during graceful shutdown');
          process.exit(1);
        }
      });
    };

    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => gracefulShutdown('SIGINT'));

  } catch (error) {
    logger.error({ error }, 'Failed to start server');
    process.exit(1);
  }
};

main();
