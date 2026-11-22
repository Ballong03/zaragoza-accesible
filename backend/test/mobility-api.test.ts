import { eq } from 'drizzle-orm';
import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '../src/db/client.js';
import { userMobility, users } from '../src/db/schema.js';
import { closeTestDb, resetDb } from './helpers/db.js';
import { makeTestApp } from './helpers/test-app.js';

let app: Express;
let db: Db;
let token: string;
beforeAll(async () => {
  ({ app, db } = await makeTestApp());
});
beforeEach(async () => {
  await resetDb(db);
  const res = await request(app)
    .post('/api/auth/register')
    .send({ name: 'Ana', email: 'ana@mail.com', password: 'contraseña1' });
  token = res.body.token;
});
afterAll(closeTestDb);

const get = (t = token) => request(app).get('/api/me/mobility').set('Authorization', `Bearer ${t}`);
const put = (body: object) =>
  request(app).put('/api/me/mobility').set('Authorization', `Bearer ${token}`).send(body);

describe('/api/me/mobility', () => {
  it('sin datos guardados devuelve profile null y overrides {}', async () => {
    const res = await get();
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ profile: null, overrides: {} });
  });

  it('PUT guarda y GET devuelve lo guardado; un segundo PUT lo sustituye', async () => {
    const first = await put({ profile: 'carrito', overrides: { maxKerbM: 0.06 } });
    expect(first.status).toBe(200);
    expect(first.body).toEqual({ profile: 'carrito', overrides: { maxKerbM: 0.06 } });
    expect((await get()).body).toEqual({ profile: 'carrito', overrides: { maxKerbM: 0.06 } });
    await put({ profile: 'silla-ruedas', overrides: { maxInclinePct: 4 } });
    expect((await get()).body).toEqual({
      profile: 'silla-ruedas',
      overrides: { maxInclinePct: 4 },
    });
    expect(await db.select().from(userMobility)).toHaveLength(1);
  });

  it('sin token → 401', async () => {
    expect((await request(app).get('/api/me/mobility')).status).toBe(401);
    expect((await request(app).put('/api/me/mobility').send({ profile: 'carrito' })).status).toBe(
      401,
    );
  });

  it('overrides fuera de rango o perfil desconocido → 400', async () => {
    expect((await put({ profile: 'carrito', overrides: { maxInclinePct: 40 } })).status).toBe(400);
    const unknown = await put({ profile: 'patinete', overrides: {} });
    expect(unknown.status).toBe(400);
    expect(unknown.body.error).toBe('Perfil de movilidad no válido.');
  });

  it('overrides es opcional en el PUT (se guarda {})', async () => {
    expect((await put({ profile: 'baja-vision' })).body).toEqual({
      profile: 'baja-vision',
      overrides: {},
    });
  });

  it('al borrar el usuario se borra su fila de user_mobility', async () => {
    await put({ profile: 'carrito', overrides: {} });
    await db.delete(users).where(eq(users.email, 'ana@mail.com'));
    expect(await db.select().from(userMobility)).toHaveLength(0);
  });
});
