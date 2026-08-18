import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import pinoHttp from 'pino-http';
import { env } from './config/env';
import { logger } from './lib/logger';
import { requestIdMiddleware } from './middleware/requestId';
import { errorHandler } from './middleware/errorHandler';
import { notFoundMiddleware } from './middleware/notFound';
import routes from './routes';

export const createApp = () => {
  const app = express();

  app.use(helmet());
  app.use(cors({ origin: env.CORS_ORIGIN, credentials: true }));
  app.use(express.json({ limit: '10kb' }));
  app.use(requestIdMiddleware);
  
  app.use(pinoHttp({
    logger,
    genReqId: (req) => req.requestId,
  }));

  app.use('/api', routes);

  app.use(notFoundMiddleware);
  app.use(errorHandler);

  return app;
};
