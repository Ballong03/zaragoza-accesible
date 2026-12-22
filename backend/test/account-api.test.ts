import { readdirSync } from 'node:fs';
import path from 'node:path';
import { eq } from 'drizzle-orm';
import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '../src/db/client.js';
import { reports, savedPlaces, userMobility, users } from '../src/db/schema.js';
import { closeTestDb, resetDb } from './helpers/db.js';
import { jpegWithExif } from './helpers/images.js';
import { insertReport } from './helpers/reports.js';
import { makeTestApp, TEST_PHOTOS_DIR } from './helpers/test-app.js';
import { newUser } from './helpers/users.js';

let app: Express;
let db: Db;
beforeAll(async () => {
  ({ app, db } = await makeTestApp());
});
beforeEach(async () => {
  await resetDb(db);
});
afterAll(closeTestDb);

const pilar = { lon: -0.8784, lat: 41.6566 };
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
const photos = () => {
  try {
    return readdirSync(path.join(TEST_PHOTOS_DIR, 'reports'));
  } catch {
    return [];
  }
};
async function reportWithPhoto(token: string) {
  const res = await request(app)
    .post('/api/reports')
    .set(auth(token))
    .field('type', 'obras')
    .field('lon', String(pilar.lon))
    .field('lat', String(pilar.lat))
    .field('description', 'Valla de obras en la acera')
    .attach('photo', await jpegWithExif(), { filename: 'foto.jpg', contentType: 'image/jpeg' });
  expect(res.status).toBe(201);
  return res.body.id as string;
}

describe('GET /api/me/stats', () => {
  it('sin sesión → 401', async () => {
    expect((await request(app).get('/api/me/stats')).status).toBe(401);
  });

  it('cuenta tus avisos por estado y tus lugares, y da la fecha de alta; no cuenta los de otros', async () => {
    const ana = await newUser(app, db);
    const luis = await newUser(app, db);
    await insertReport(db, { ...pilar, userId: ana.id, status: 'pendiente' });
    await insertReport(db, { ...pilar, userId: ana.id, status: 'aceptado' });
    await insertReport(db, { ...pilar, userId: ana.id, status: 'resuelto' });
    await insertReport(db, { ...pilar, userId: luis.id, status: 'resuelto' });
    await db
      .insert(savedPlaces)
      .values({ userId: ana.id, name: 'Casa', label: 'Coso, 1', ...pilar });
    const res = await request(app).get('/api/me/stats').set(auth(ana.token));
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      reports: { total: 3, pending: 1, accepted: 1, resolved: 1 },
      savedPlaces: 1,
      memberSince: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
    });
  });
});

describe('DELETE /api/me', () => {
  it('sin sesión → 401', async () => {
    expect((await request(app).delete('/api/me').send({})).status).toBe(401);
  });

  it('borra la cuenta, sus lugares y su perfil; los avisos quedan sin dueño y la sesión deja de valer', async () => {
    const ana = await newUser(app, db);
    await request(app)
      .put('/api/me/mobility')
      .set(auth(ana.token))
      .send({ profileSlug: 'carrito' });
    await db
      .insert(savedPlaces)
      .values({ userId: ana.id, name: 'Casa', label: 'Coso, 1', ...pilar });
    const r = await insertReport(db, { ...pilar, userId: ana.id });
    const res = await request(app)
      .delete('/api/me')
      .set(auth(ana.token))
      .send({ deleteReports: false });
    expect(res.status).toBe(204);
    expect(await db.select().from(users).where(eq(users.id, ana.id))).toHaveLength(0);
    expect(await db.select().from(savedPlaces)).toHaveLength(0);
    expect(await db.select().from(userMobility)).toHaveLength(0);
    const [kept] = await db.select().from(reports).where(eq(reports.id, r.id));
    expect(kept!.userId).toBeNull();
    expect((await request(app).get('/api/me/stats').set(auth(ana.token))).status).toBe(401);
  });

  it('con deleteReports borra también sus avisos y sus fotos, no los de otros', async () => {
    const ana = await newUser(app, db);
    const luis = await newUser(app, db);
    await reportWithPhoto(ana.token);
    const deLuis = await reportWithPhoto(luis.token);
    expect(photos()).toHaveLength(2);
    const res = await request(app)
      .delete('/api/me')
      .set(auth(ana.token))
      .send({ deleteReports: true });
    expect(res.status).toBe(204);
    expect((await db.select().from(reports)).map((x) => x.id)).toEqual([deLuis]);
    expect(photos()).toHaveLength(1);
  });

  it('el último administrador no puede borrarse (409); si hay otro, sí', async () => {
    const admin = await newUser(app, db, 'admin');
    const res = await request(app).delete('/api/me').set(auth(admin.token)).send({});
    expect(res.status).toBe(409);
    expect(res.body.error).toBe(
      'Eres la única cuenta de administración: no se puede borrar sin dejar a otra persona como administradora.',
    );
    await newUser(app, db, 'admin');
    expect((await request(app).delete('/api/me').set(auth(admin.token)).send({})).status).toBe(204);
  });

  it('la cuenta de evaluación no cuenta como otro administrador', async () => {
    const { app: a } = await makeTestApp({
      env: {
        EVALUATOR_ACCESS_KEY: 'k'.repeat(40),
        EVALUATOR_ACCESS_UNTIL: '2099-01-01',
        EVALUATOR_EMAIL: 'eval@zaragoza-a-paso.invalid',
      },
    });
    const admin = await newUser(a, db, 'admin');
    await db.insert(users).values({
      name: 'Evaluación',
      email: 'eval@zaragoza-a-paso.invalid',
      passwordHash: 'x',
      role: 'admin',
    });
    expect((await request(a).delete('/api/me').set(auth(admin.token)).send({})).status).toBe(409);
  });

  it('al borrarse, su id desaparece de los avisos que aceptó', async () => {
    const admin = await newUser(app, db, 'admin');
    await newUser(app, db, 'admin');
    const r = await insertReport(db, { ...pilar });
    await db.update(reports).set({ acceptedBy: admin.id }).where(eq(reports.id, r.id));
    expect((await request(app).delete('/api/me').set(auth(admin.token)).send({})).status).toBe(204);
    const [row] = await db.select().from(reports).where(eq(reports.id, r.id));
    expect(row!.acceptedBy).toBeNull();
  });

  it('una ruta inexistente de /api/me sin sesión → 404, no 401', async () => {
    expect((await request(app).get('/api/me/no-existe')).status).toBe(404);
  });

  it('deleteReports que no sea booleano → 400', async () => {
    const ana = await newUser(app, db);
    const res = await request(app)
      .delete('/api/me')
      .set(auth(ana.token))
      .send({ deleteReports: 'sí' });
    expect(res.status).toBe(400);
  });
});
