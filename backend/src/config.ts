export type NodeEnv = 'development' | 'test' | 'production';

export interface Config {
  port: number;
  databaseUrl: string;
  jwtSecret: string;
  corsOrigins: string[];
  nodeEnv: NodeEnv;
}

const MIN_SECRET_LENGTH = 32;

/** Lee y valida la configuración. Lanza un Error con la variable que falla; nunca usa valores inseguros. */
export function loadConfig(env: NodeJS.ProcessEnv): Config {
  const databaseUrl = env.DATABASE_URL?.trim();
  if (!databaseUrl) throw new Error('Falta la variable de entorno DATABASE_URL');

  const jwtSecret = env.JWT_SECRET?.trim();
  if (!jwtSecret) throw new Error('Falta la variable de entorno JWT_SECRET');
  if (jwtSecret.length < MIN_SECRET_LENGTH) {
    throw new Error(`JWT_SECRET debe tener al menos ${MIN_SECRET_LENGTH} caracteres`);
  }

  const port = Number(env.PORT ?? 3000);
  if (!Number.isInteger(port) || port <= 0) throw new Error('PORT debe ser un número de puerto');

  const nodeEnv = (env.NODE_ENV ?? 'development') as NodeEnv;
  if (!['development', 'test', 'production'].includes(nodeEnv)) {
    throw new Error('NODE_ENV debe ser development, test o production');
  }

  const corsOrigins = (env.CORS_ORIGINS ?? 'http://localhost:4200')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  return { port, databaseUrl, jwtSecret, corsOrigins, nodeEnv };
}
