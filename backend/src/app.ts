import cors from 'cors';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import type { Config } from './config.js';
import type { Db } from './db/client.js';
import { errorHandler, notFound } from './middleware/error-handler.js';
import { adminProfilesRoutes } from './modules/profiles/profiles.admin.js';
import { adminReportTypesRoutes } from './modules/reports/report-types.admin.js';
import { adminUsersRoutes } from './modules/admin/users.admin.js';
import { adminRoutes } from './modules/admin/admin.routes.js';
import { authRoutes } from './modules/auth/auth.routes.js';
import { createGoogleVerifier, type GoogleVerifier } from './modules/auth/google-verifier.js';
import { createOrsClient, type OrsClient } from './modules/routing/ors-client.js';
import { geocodeRoutes, routingRoutes } from './modules/routing/routing.routes.js';
import { mobilityRoutes } from './modules/me/mobility.routes.js';
import { placesRoutes } from './modules/me/places.routes.js';
import { accountRoutes } from './modules/me/account.routes.js';
import { createPhotoStorage, type PhotoStorage } from './modules/reports/photo-storage.js';
import { adminReportsRoutes } from './modules/reports/admin-reports.routes.js';
import { reportsRoutes } from './modules/reports/reports.routes.js';
import { reportTypesRoutes } from './modules/reports/report-types.routes.js';
import { profilesRoutes } from './modules/profiles/profiles.routes.js';
import { healthRoutes } from './modules/health/health.routes.js';
import { assistantRoutes } from './modules/assistant/assistant.routes.js';
import {
  adminOfficialRoutes,
  officialLayersRoutes,
  officialWorksRoutes,
} from './modules/official/official.routes.js';
import type { AiProvider } from './modules/ai/ai-provider.js';
import { createAiProvider } from './modules/ai/create-ai-provider.js';

export interface AppDeps {
  config: Config;
  db: Db;
  /** Intentos de login/registro por IP cada 15 minutos (por defecto 20). */
  authRateLimit?: number;
  /** Cliente de OpenRouteService; si no se pasa, se crea desde la configuración. */
  ors?: OrsClient;
  /** Peticiones de ruta por IP cada 5 minutos (por defecto 30). */
  routeRateLimit?: number;
  /** Almacenamiento de fotos; si no se pasa, se crea desde la configuración. */
  photos?: PhotoStorage;
  /** Avisos nuevos por IP cada 15 minutos (por defecto 10). */
  reportRateLimit?: number;
  /** Proveedor de IA; si no se pasa, se crea desde la configuración (desactivado sin clave). */
  ai?: AiProvider;
  /** Preguntas al asistente por IP cada 5 minutos (por defecto 10). */
  assistantRateLimit?: number;
  /** fetch para descargar los datos del Ayuntamiento (se simula en las pruebas). */
  officialFetch?: typeof fetch;
  /** Verificador de Google; null lo desactiva. Si no se pasa, se crea con GOOGLE_CLIENT_ID. */
  google?: GoogleVerifier | null;
}

const AUTH_WINDOW_MS = 15 * 60 * 1000;

/** Proxies de confianza delante del back en producción: Vercel y Render. */
export const TRUSTED_PROXY_HOPS = 2;

export function createApp({
  config,
  db,
  authRateLimit = 20,
  ors = createOrsClient({ baseUrl: config.orsBaseUrl, apiKey: config.orsApiKey }),
  routeRateLimit = 30,
  photos = createPhotoStorage(config),
  reportRateLimit = 10,
  ai = createAiProvider(config),
  assistantRateLimit = 10,
  officialFetch = fetch,
  google = createGoogleVerifier(config.googleClientId),
}: AppDeps): express.Express {
  const app = express();
  app.disable('x-powered-by');
  // En producción hay dos proxies delante: Vercel (la web reenvía /api/* aquí; ver frontend/vercel.json)
  // y el de Render. Con 2 saltos, req.ip es la IP real del visitante y los límites de peticiones
  // cuentan a cada persona por separado, no a todas juntas como si fueran «Vercel».
  if (config.nodeEnv === 'production') app.set('trust proxy', TRUSTED_PROXY_HOPS);

  // Frena el ataque por fuerza bruta a contraseñas y evita saturar la instancia con bcrypt.
  const authLimiter = rateLimit({
    windowMs: AUTH_WINDOW_MS,
    limit: authRateLimit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Demasiados intentos. Espera unos minutos y vuelve a intentarlo.' },
  });
  app.use(cors({ origin: config.corsOrigins }));
  app.use(express.json({ limit: '100kb' }));

  app.use('/api/health', healthRoutes(db));
  app.use(
    ['/api/auth/login', '/api/auth/register', '/api/auth/google', '/api/auth/evaluator'],
    authLimiter,
  );
  app.use(
    '/api/auth',
    authRoutes({
      db,
      jwtSecret: config.jwtSecret,
      google,
      evaluatorAccess: config.evaluatorAccess,
    }),
  );
  app.use('/api/profiles', profilesRoutes(db));
  app.use('/api/report-types', reportTypesRoutes(db));
  app.use(
    '/api/reports',
    reportsRoutes({
      db,
      jwtSecret: config.jwtSecret,
      photos,
      ai,
      createLimiter: rateLimit({
        windowMs: 15 * 60 * 1000,
        limit: reportRateLimit,
        standardHeaders: 'draft-7',
        legacyHeaders: false,
        message: { error: 'Has enviado muchos avisos seguidos. Espera unos minutos.' },
      }),
    }),
  );
  app.use('/api/me/mobility', mobilityRoutes({ db, jwtSecret: config.jwtSecret }));
  app.use('/api/me/places', placesRoutes({ db, jwtSecret: config.jwtSecret }));
  app.use(
    '/api/me',
    accountRoutes({
      db,
      jwtSecret: config.jwtSecret,
      photos,
      ...(config.evaluatorAccess && { evaluatorEmail: config.evaluatorAccess.email }),
    }),
  );
  app.use(
    '/api/routes',
    rateLimit({
      windowMs: 5 * 60 * 1000,
      limit: routeRateLimit,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      message: { error: 'Has pedido muchas rutas seguidas. Espera unos minutos.' },
    }),
    routingRoutes({ db, ors }),
  );
  app.use(
    '/api/geocode',
    rateLimit({
      windowMs: 60 * 1000,
      limit: 60,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      message: { error: 'Demasiadas búsquedas seguidas. Espera un momento.' },
    }),
    geocodeRoutes({ ors }),
  );
  app.use(
    '/api/assistant',
    rateLimit({
      windowMs: 5 * 60 * 1000,
      limit: assistantRateLimit,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      message: { error: 'Has hecho muchas preguntas seguidas. Espera unos minutos.' },
    }),
    assistantRoutes({ db, ors, ai, jwtSecret: config.jwtSecret }),
  );
  app.use('/api/official-layers', officialLayersRoutes({ db }));
  app.use('/api/official-works', officialWorksRoutes({ db }));
  app.use(
    '/api/admin/official',
    adminOfficialRoutes({ db, jwtSecret: config.jwtSecret, fetchFn: officialFetch }),
  );
  app.use('/api/admin/profiles', adminProfilesRoutes({ db, jwtSecret: config.jwtSecret }));
  app.use('/api/admin/report-types', adminReportTypesRoutes({ db, jwtSecret: config.jwtSecret }));
  app.use('/api/admin/users', adminUsersRoutes({ db, jwtSecret: config.jwtSecret }));
  app.use(
    '/api/admin/reports',
    adminReportsRoutes({ db, jwtSecret: config.jwtSecret, photos, ai }),
  );
  app.use('/api/admin', adminRoutes({ db, jwtSecret: config.jwtSecret }));

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
