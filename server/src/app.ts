import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { pinoHttp } from 'pino-http';
import { env } from './config/env.js';
import { logger } from './lib/logger.js';
import { requestIdMiddleware } from './middleware/requestId.js';
import { resolveTenant } from './middleware/resolveTenant.js';
import { errorHandler } from './middleware/errorHandler.js';
import { notFoundMiddleware } from './middleware/notFound.js';
import { mountSwagger } from './config/swagger.js';
import routes from './routes/index.js';

export const createApp = () => {
  const app = express();

  app.use(helmet());
  app.use(cors({ origin: env.CORS_ORIGIN, credentials: true }));
  app.use(express.json({ limit: '10kb' }));
  app.use(requestIdMiddleware);

  app.use(pinoHttp({
    logger,
    genReqId: (req: express.Request) => req.requestId,
  }));

  // Resolve tenant from X-Tenant-Slug header or subdomain on every request.
  // Permissive: passes through if no slug found. Routes enforce tenant presence
  // where needed via requireTenant() or authorize().
  app.use(resolveTenant);

  // Favicon handler to prevent 404 noise in browser logs
  app.get('/favicon.ico', (_req, res) => {
    res.status(204).end();
  });

  // Root redirect to Swagger documentation
  app.get('/', (_req, res) => {
    res.redirect('/api-docs');
  });

  // Swagger UI — interactive API documentation at /api-docs
  mountSwagger(app);

  app.use('/api', routes);

  app.use(notFoundMiddleware);
  app.use(errorHandler);

  return app;
};
