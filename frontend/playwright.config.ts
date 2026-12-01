import os from 'node:os';
import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';

const testDb = process.env.TEST_DATABASE_URL ?? 'postgres://za:za@localhost:5432/zaragoza_test';
export const E2E_ADMIN = { email: 'admin@test.local', password: 'admin-e2e-clave' };
/** Clave del enlace de acceso para el evaluador en las e2e (no es la de producción). */
export const E2E_EVALUATOR_KEY = 'e2e-evaluador-'.padEnd(40, 'k');

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  globalSetup: './e2e/global-setup.ts',
  use: { baseURL: 'http://localhost:4200', trace: 'off' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'npx tsx src/server.ts',
      cwd: '../backend',
      url: 'http://localhost:3000/api/health',
      reuseExistingServer: !process.env.CI,
      env: {
        DATABASE_URL: testDb,
        JWT_SECRET: 'e2e-secret-'.padEnd(40, 'x'),
        // Las pruebas e2e no llaman a OpenRouteService (se simula con page.route); basta un valor.
        ORS_API_KEY: 'e2e-no-usada',
        // Sin clave de Gemini: la IA queda desactivada (se prueba que la app funciona sin ella).
        GEMINI_API_KEY: '',
        // Las e2e registran muchas cuentas seguidas desde la misma IP.
        AUTH_RATE_LIMIT: '1000',
        REPORT_RATE_LIMIT: '1000',
        EVALUATOR_ACCESS_KEY: E2E_EVALUATOR_KEY,
        EVALUATOR_ACCESS_UNTIL: '2099-12-31',
        PHOTO_STORAGE: 'local',
        PHOTOS_DIR: path.join(os.tmpdir(), 'za-e2e-fotos'),
        CORS_ORIGINS: 'http://localhost:4200',
        PORT: '3000',
      },
    },
    {
      command: 'npx ng serve --port 4200',
      url: 'http://localhost:4200',
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
    },
  ],
});
