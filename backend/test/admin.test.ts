import { eq } from 'drizzle-orm';
import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '../src/db/client.js';
import { users } from '../src/db/schema.js';
import { closeTestDb, resetDb } from './helpers/db.js';
import { makeTestApp } from './helpers/test-app.js';

let app: Express;
let db: Db;
beforeAll(async () => {
  ({ app, db } = await makeTestApp());
});
beforeEach(() => resetDb(db));
afterAll(closeTestDb);

async function registerAs(email: string, role: 'user' | 'admin' = 'user') {
  const res = await request(app)
    .post('/api/auth/register')
    .send({ name: 'Persona', email, password: 'contraseña1' });
  if (role === 'admin') await db.update(users).set({ role }).where(eq(users.email, email));
  return res.body.token as string;
}
const stats = (token?: string) => {
  const r = request(app).get('/api/admin/stats');
  return token ? r.set('Authorization', `Bearer ${token}`) : r;
};

describe('admin', () => {
  it('un administrador obtiene /api/admin/stats con el número de usuarios', async () => {
    const admin = await registerAs('admin@mail.com', 'admin');
    await registerAs('user@mail.com');
    const res = await stats(admin);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      users: 2,
      blockedUsers: 0,
      reports: { pendiente: 0, aceptado: 0, resuelto: 0, revisar: 0 },
    });
  });

  it('un usuario normal recibe 403 en /api/admin/stats', async () => {
    const res = await stats(await registerAs('user@mail.com'));
    expect(res.status).toBe(403);
    expect(res.body.error).toBe('No tienes permiso');
  });

  it('sin token se recibe 401 en /api/admin/stats', async () => {
    expect((await stats()).status).toBe(401);
  });

  it('si se quita el rol de administrador, su token deja de servir para /api/admin (403)', async () => {
    const token = await registerAs('admin@mail.com', 'admin');
    expect((await stats(token)).status).toBe(200);
    await db.update(users).set({ role: 'user' }).where(eq(users.email, 'admin@mail.com'));
    expect((await stats(token)).status).toBe(403);
  });

  it('si se borra al usuario, /api/auth/me con su token devuelve 401', async () => {
    const token = await registerAs('user@mail.com');
    await db.delete(users).where(eq(users.email, 'user@mail.com'));
    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(401);
  });
});
