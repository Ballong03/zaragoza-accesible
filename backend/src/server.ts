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

// Solo para el servidor de pruebas e2e; en producción se usa el valor por defecto (20).
const authRateLimit = Number(process.env.AUTH_RATE_LIMIT) || undefined;
const reportRateLimit = Number(process.env.REPORT_RATE_LIMIT) || undefined;
const app = createApp({ config, db, authRateLimit, reportRateLimit });
app.listen(config.port, () => {
  console.log(`API escuchando en http://localhost:${config.port}`);
});
