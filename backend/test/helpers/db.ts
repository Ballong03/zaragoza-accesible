import { sql } from 'drizzle-orm';
import { createDb, runMigrations, type Db } from '../../src/db/client.js';
import { testDatabaseUrl } from './test-app.js';

let handle: ReturnType<typeof createDb> | undefined;
let ready: Promise<Db> | undefined;

/** Conexión a TEST_DATABASE_URL con las migraciones aplicadas (una vez por fichero de pruebas). */
export function getTestDb(): Promise<Db> {
  ready ??= (async () => {
    handle = createDb(testDatabaseUrl());
    await runMigrations(handle.db);
    return handle.db;
  })();
  return ready;
}

export async function resetDb(db: Db): Promise<void> {
  await db.execute(sql`TRUNCATE users, user_mobility, reports, official_features CASCADE`);
  await db.execute(
    sql`UPDATE official_layers SET synced_at = NULL, source_updated_at = NULL, last_error = NULL, last_error_at = NULL`,
  );
}

export async function closeTestDb(): Promise<void> {
  await handle?.close();
  handle = undefined;
  ready = undefined;
}
