import cors from 'cors';
import express from 'express';
import type { Config } from './config.js';
import { errorHandler, notFound } from './middleware/error-handler.js';
import { healthRoutes } from './modules/health/health.routes.js';

export interface AppDeps {
  config: Config;
  db: unknown;
}

export function createApp({ config }: AppDeps): express.Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(cors({ origin: config.corsOrigins }));
  app.use(express.json({ limit: '100kb' }));

  app.use('/api/health', healthRoutes());

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
