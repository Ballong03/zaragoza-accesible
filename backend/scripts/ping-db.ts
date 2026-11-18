import { sql } from 'drizzle-orm';
import { createDb } from '../src/db/client.js';

if (!process.env.DATABASE_URL) {
  console.error('Falta la variable de entorno DATABASE_URL');
  process.exit(1);
}
const { db, close } = createDb(process.env.DATABASE_URL);
try {
  await db.execute(sql`SELECT 1`);
  console.log('Base de datos activa.');
} catch (err) {
  console.error(`No se pudo conectar: ${(err as Error).message}`);
  process.exitCode = 1;
} finally {
  await close();
}
