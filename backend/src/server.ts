import { createApp } from './app.js';
import { loadConfig, type Config } from './config.js';
import { createDb, runMigrations } from './db/client.js';

let config: Config;
try {
  config = loadConfig(process.env);
} catch (err) {
  console.error(`No se puede arrancar: ${(err as Error).message}`);
  process.exit(1);
}

const { db } = createDb(config.databaseUrl);
try {
  await runMigrations(db);
} catch (err) {
  console.error(`No se pudieron aplicar las migraciones: ${(err as Error).message}`);
  process.exit(1);
}

// Solo para el servidor de pruebas e2e: en producción se ignoran y se usan los valores por defecto.
const testLimit = (value: string | undefined): number | undefined => {
  if (config.nodeEnv === 'production') return undefined;
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : undefined;
};
const authRateLimit = testLimit(process.env.AUTH_RATE_LIMIT);
const reportRateLimit = testLimit(process.env.REPORT_RATE_LIMIT);
const app = createApp({ config, db, authRateLimit, reportRateLimit });
app.listen(config.port, () => {
  console.log(`API escuchando en http://localhost:${config.port}`);
});
