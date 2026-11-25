import { runMigrations, type Db } from '../../db/client.js';
import { syncAll } from './sync.js';

/**
 * Lo que hace la tarea diaria: aplica las migraciones (por si Render aún no ha desplegado la versión
 * con las tablas nuevas), sincroniza las tres capas e imprime una línea por capa.
 * Devuelve el código de salida: 1 solo si fallan todas.
 */
export async function runSync(
  db: Db,
  fetchFn: typeof fetch,
  log: (line: string) => void,
): Promise<number> {
  await runMigrations(db);
  const results = await syncAll(db, fetchFn);
  for (const r of results) {
    log(
      r.ok
        ? `✔ ${r.slug}: ${r.count} elementos${r.discarded ? ` (${r.discarded} descartados)` : ''}`
        : `✘ ${r.slug}: ${r.error}`,
    );
  }
  return results.some((r) => r.ok) ? 0 : 1;
}
