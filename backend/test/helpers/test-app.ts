import type { AiProvider } from '../../src/modules/ai/ai-provider.js';
import type { GoogleVerifier } from '../../src/modules/auth/google-verifier.js';
import { fakeAi } from './fake-ai.js';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createApp } from '../../src/app.js';
import { loadConfig } from '../../src/config.js';
import { getTestDb } from './db.js';

/** Carpeta temporal de fotos para las pruebas (una por proceso). */
export const TEST_PHOTOS_DIR = mkdtempSync(path.join(tmpdir(), 'za-fotos-'));

export const TEST_JWT_SECRET = 'test-secret-'.padEnd(40, 'x');

export function testConfig(extra: Record<string, string> = {}) {
  return loadConfig({
    ...extra,
    DATABASE_URL: testDatabaseUrl(),
    JWT_SECRET: TEST_JWT_SECRET,
    ORS_API_KEY: 'test-ors-key',
    PHOTOS_DIR: TEST_PHOTOS_DIR,
    NODE_ENV: 'test',
  });
}

export function testDatabaseUrl(): string {
  return process.env.TEST_DATABASE_URL ?? 'postgres://za:za@localhost:5432/zaragoza_test';
}

export async function makeTestApp(
  o: { ai?: AiProvider; google?: GoogleVerifier | null; env?: Record<string, string> } = {},
) {
  const db = await getTestDb();
  // Límite alto: las pruebas de auth hacen muchas peticiones; el límite se prueba aparte.
  return {
    app: createApp({
      config: testConfig(o.env),
      db,
      authRateLimit: 10_000,
      routeRateLimit: 10_000,
      reportRateLimit: 10_000,
      assistantRateLimit: 10_000,
      ai: o.ai ?? fakeAi(),
      google: o.google === undefined ? null : o.google,
    }),
    db,
  };
}
