import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '../src/db/client.js';
import { users } from '../src/db/schema.js';
import { seedAdmin } from '../src/modules/admin/seed-admin.js';
import { closeTestDb, resetDb } from './helpers/db.js';
import { makeTestApp } from './helpers/test-app.js';

let app: Express;
let db: Db;
beforeAll(async () => {
  ({ app, db } = await makeTestApp());
});
beforeEach(() => resetDb(db));
afterAll(closeTestDb);

describe('seedAdmin', () => {
  it('crea el administrador y, si se ejecuta de nuevo, lo actualiza sin duplicarlo', async () => {
    expect(
      await seedAdmin(db, { email: ' Admin@Mail.com', password: 'primera-clave', name: 'Admin' }),
    ).toBe('created');
    expect(
      await seedAdmin(db, { email: 'admin@mail.com', password: 'segunda-clave', name: 'Admin' }),
    ).toBe('updated');
    const rows = await db.select().from(users);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ email: 'admin@mail.com', role: 'admin', blocked: false });
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@mail.com', password: 'segunda-clave' });
    expect(res.status).toBe(200);
    expect(res.body.user.role).toBe('admin');
  });

  it('convierte en administrador a un usuario existente', async () => {
    await request(app)
      .post('/api/auth/register')
      .send({ name: 'Ana', email: 'ana@mail.com', password: 'contraseña1' });
    expect(
      await seedAdmin(db, { email: 'ana@mail.com', password: 'nueva-clave1', name: 'Ana' }),
    ).toBe('updated');
    const [row] = await db.select().from(users);
    expect(row!.role).toBe('admin');
  });

  it('rechaza datos no válidos (contraseña corta)', async () => {
    await expect(
      seedAdmin(db, { email: 'a@mail.com', password: 'corta', name: 'A' }),
    ).rejects.toThrow(/contraseña/);
  });
});
