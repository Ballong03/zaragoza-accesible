import { createDb, runMigrations } from '../src/db/client.js';
import { seedAdmin } from '../src/modules/admin/seed-admin.js';

const { DATABASE_URL, ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_NAME } = process.env;
const missing = Object.entries({ DATABASE_URL, ADMIN_EMAIL, ADMIN_PASSWORD })
  .filter(([, v]) => !v)
  .map(([k]) => k);
if (missing.length) {
  console.error(`Faltan variables de entorno: ${missing.join(', ')}`);
  process.exit(1);
}

const { db, close } = createDb(DATABASE_URL!);
try {
  await runMigrations(db);
  const result = await seedAdmin(db, {
    email: ADMIN_EMAIL!,
    password: ADMIN_PASSWORD!,
    name: ADMIN_NAME || 'Administración',
  });
  console.log(result === 'created' ? 'Administrador creado.' : 'Administrador actualizado.');
} catch (err) {
  console.error(`Error: ${(err as Error).message}`);
  process.exitCode = 1;
} finally {
  await close();
}
