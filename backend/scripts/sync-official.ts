import { createDb } from '../src/db/client.js';
import { runSync } from '../src/modules/official/run-sync.js';

if (!process.env.DATABASE_URL) {
  console.error('Falta la variable de entorno DATABASE_URL');
  process.exit(1);
}
const { db, close } = createDb(process.env.DATABASE_URL);
try {
  process.exitCode = await runSync(db, fetch, (line) => console.log(line));
} catch (err) {
  console.error(`No se pudo sincronizar: ${(err as Error).message}`);
  process.exitCode = 1;
} finally {
  await close();
}
