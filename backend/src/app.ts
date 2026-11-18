import cors from 'cors';
import express from 'express';
import type { Config } from './config.js';
import type { Db } from './db/client.js';
import { errorHandler, notFound } from './middleware/error-handler.js';
import { adminRoutes } from './modules/admin/admin.routes.js';
import { authRoutes } from './modules/auth/auth.routes.js';
import { healthRoutes } from './modules/health/health.routes.js';

export interface AppDeps {
  config: Config;
  db: Db;
}

export function createApp({ config, db }: AppDeps): express.Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(cors({ origin: config.corsOrigins }));
  app.use(express.json({ limit: '100kb' }));

  app.use('/api/health', healthRoutes(db));
  app.use('/api/auth', authRoutes({ db, jwtSecret: config.jwtSecret }));
  app.use('/api/admin', adminRoutes({ db, jwtSecret: config.jwtSecret }));

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
