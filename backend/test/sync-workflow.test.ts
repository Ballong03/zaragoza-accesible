import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const yml = readFileSync(
  new URL('../../.github/workflows/sync-official.yml', import.meta.url),
  'utf8',
);

describe('workflow de sincronización', () => {
  it('solo se ejecuta desde main: aplica migraciones en producción', () => {
    expect(yml).toContain("if: github.ref == 'refs/heads/main'");
  });
  it('permisos mínimos, sin ejecuciones simultáneas y con tiempo límite', () => {
    expect(yml).toMatch(/permissions:\s*\n\s+contents: read/);
    expect(yml).toMatch(/concurrency:\s*\n\s+group: sync-official/);
    expect(yml).toMatch(/timeout-minutes: \d+/);
  });
  it('se ejecuta cada hora', () => {
    expect(yml).toContain("cron: '23 * * * *'");
  });
});
