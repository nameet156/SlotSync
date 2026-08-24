import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import pinoHttp from 'pino-http';
import { env } from './config/env';
import { logger } from './lib/logger';
import { requestIdMiddleware } from './middleware/requestId';
import { resolveTenant } from './middleware/resolveTenant';
import { errorHandler } from './middleware/errorHandler';
import { notFoundMiddleware } from './middleware/notFound';
import { mountSwagger } from './config/swagger';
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

  // Resolve tenant from X-Tenant-Slug header or subdomain on every request.
  // Permissive: passes through if no slug found. Routes enforce tenant presence
  // where needed via requireTenant() or authorize().
  app.use(resolveTenant);

  // Swagger UI — interactive API documentation at /api-docs
  mountSwagger(app);

  app.use('/api', routes);

  app.use(notFoundMiddleware);
  app.use(errorHandler);

  return app;
};

