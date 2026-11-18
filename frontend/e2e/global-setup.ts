import { execSync } from 'node:child_process';
import { E2E_ADMIN } from '../playwright.config';

export default function globalSetup() {
  execSync('npx tsx scripts/seed-admin.ts', {
    cwd: '../backend',
    stdio: 'inherit',
    env: {
      ...process.env,
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? 'postgres://za:za@localhost:5432/zaragoza_test',
      ADMIN_EMAIL: E2E_ADMIN.email,
      ADMIN_PASSWORD: E2E_ADMIN.password,
      ADMIN_NAME: 'Admin E2E',
    },
  });
}
