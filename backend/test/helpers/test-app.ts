import { createApp } from '../../src/app.js';
import { loadConfig } from '../../src/config.js';
import { getTestDb } from './db.js';

export const TEST_JWT_SECRET = 'test-secret-'.padEnd(40, 'x');

export function testConfig() {
  return loadConfig({
    DATABASE_URL: testDatabaseUrl(),
    JWT_SECRET: TEST_JWT_SECRET,
    ORS_API_KEY: 'test-ors-key',
    NODE_ENV: 'test',
  });
}

export function testDatabaseUrl(): string {
  return process.env.TEST_DATABASE_URL ?? 'postgres://za:za@localhost:5432/zaragoza_test';
}

export async function makeTestApp() {
  const db = await getTestDb();
  // Límite alto: las pruebas de auth hacen muchas peticiones; el límite se prueba aparte.
  return {
    app: createApp({ config: testConfig(), db, authRateLimit: 10_000, routeRateLimit: 10_000 }),
    db,
  };
}
