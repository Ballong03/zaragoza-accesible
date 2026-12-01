import { eq, sql } from 'drizzle-orm';
import { officialFeatures } from '../src/db/schema.js';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Db } from '../src/db/client.js';
import { runSync } from '../src/modules/official/run-sync.js';
import { closeTestDb, getTestDb, resetDb } from './helpers/db.js';
import { fixture } from './helpers/fixtures.js';

let db: Db;
beforeAll(async () => {
  db = await getTestDb();
});
afterAll(async () => {
  await resetDb(db);
  await closeTestDb();
});

const okFetch = vi.fn(async (u: string) => {
  const name = u.includes('incidencia')
    ? 'zgz-obras'
    : u.includes('aparcamiento')
      ? 'zgz-pmr'
      : 'zgz-aseos';
  return new Response(JSON.stringify(fixture(name)), { status: 200 });
}) as unknown as typeof fetch;
const downFetch = vi.fn(
  async () => new Response('caído', { status: 503 }),
) as unknown as typeof fetch;

/** `when` de 0005_last_the_leader en meta/_journal.json. */
const OFFICIAL_MIGRATION_WHEN = 1795607776809;

describe('runSync', () => {
  it('runSync aplica las migraciones y sincroniza aunque falten las tablas oficiales', async () => {
    // Simula una base de datos en la que aún no se ha aplicado la migración de los datos
    // oficiales (0005) ni las posteriores (0006 y 0007 tocan users; 0008 crea saved_places): se deshacen y se borran sus registros.
    await resetDb(db);
    await db.execute(sql`DROP TABLE official_features, official_layers, saved_places`);
    await db.execute(
      sql`ALTER TABLE users DROP CONSTRAINT users_login_method, DROP COLUMN google_sub, DROP COLUMN sessions_valid_after, ALTER COLUMN password_hash SET NOT NULL`,
    );
    await db.execute(
      sql`DELETE FROM drizzle.__drizzle_migrations WHERE created_at >= ${OFFICIAL_MIGRATION_WHEN}`,
    );
    const lines: string[] = [];
    const code = await runSync(db, okFetch, (l) => lines.push(l));
    expect(code).toBe(0);
    const rows = await db
      .select()
      .from(officialFeatures)
      .where(eq(officialFeatures.layerSlug, 'aseos'));
    expect(rows).toHaveLength(3);
  });

  it('imprime una línea por capa con su resultado', async () => {
    await resetDb(db);
    const lines: string[] = [];
    await runSync(db, okFetch, (l) => lines.push(l));
    expect(lines.filter((l) => /^(✔|✘) /.test(l))).toHaveLength(3);
    expect(lines.some((l) => l.startsWith('✔ aseos: 3 elementos'))).toBe(true);
  });

  it('devuelve 0 si alguna capa va bien y 1 si fallan todas', async () => {
    await resetDb(db);
    const lines: string[] = [];
    expect(await runSync(db, downFetch, (l) => lines.push(l))).toBe(1);
    expect(lines.filter((l) => l.startsWith('✘ '))).toHaveLength(3);
    const mixed = vi.fn(async (u: string) =>
      u.includes('category/1040')
        ? new Response(JSON.stringify(fixture('zgz-aseos')), { status: 200 })
        : new Response('', { status: 500 }),
    ) as unknown as typeof fetch;
    expect(await runSync(db, mixed, () => undefined)).toBe(0);
  });
});
