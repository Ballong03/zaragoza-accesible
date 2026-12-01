import { eq } from 'drizzle-orm';
import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '../src/db/client.js';
import { savedPlaces, users } from '../src/db/schema.js';
import { closeTestDb, resetDb } from './helpers/db.js';
import { makeTestApp } from './helpers/test-app.js';
import { newUser } from './helpers/users.js';

let app: Express;
let db: Db;
let ana: { token: string; id: string };
let luis: { token: string; id: string };
beforeAll(async () => {
  ({ app, db } = await makeTestApp());
});
beforeEach(async () => {
  await resetDb(db);
  ana = await newUser(app, db);
  luis = await newUser(app, db);
});
afterAll(closeTestDb);

const pilar = { lon: -0.8784, lat: 41.6566, label: 'Plaza del Pilar, Zaragoza' };
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
const list = (t = ana.token) => request(app).get('/api/me/places').set(auth(t));
const create = (body: object, t = ana.token) =>
  request(app).post('/api/me/places').set(auth(t)).send(body);

describe('/api/me/places', () => {
  it('sin sesión → 401', async () => {
    expect((await request(app).get('/api/me/places')).status).toBe(401);
    expect(
      (await request(app).post('/api/me/places').send({ name: 'Casa', place: pilar })).status,
    ).toBe(401);
  });

  it('crea, lista ordenado por nombre, edita y borra', async () => {
    const a = await create({ name: '  Trabajo ', place: pilar });
    expect(a.status).toBe(201);
    expect(a.body).toEqual({ id: expect.any(Number), name: 'Trabajo', ...pilar });
    await create({ name: 'Casa', place: { ...pilar, label: 'Calle Alfonso I, 10' } });
    const l = await list();
    expect(l.body.places.map((p: { name: string }) => p.name)).toEqual(['Casa', 'Trabajo']);

    const upd = await request(app)
      .patch(`/api/me/places/${a.body.id}`)
      .set(auth(ana.token))
      .send({ name: 'Oficina', place: { lon: -0.89, lat: 41.65, label: 'Coso, 1' } });
    expect(upd.status).toBe(200);
    expect(upd.body).toMatchObject({ name: 'Oficina', label: 'Coso, 1', lon: -0.89 });

    expect(
      (await request(app).delete(`/api/me/places/${a.body.id}`).set(auth(ana.token))).status,
    ).toBe(204);
    expect((await list()).body.places).toHaveLength(1);
  });

  it('nombre vacío o > 40 → 400; fuera de Zaragoza → 400 con el mensaje', async () => {
    expect((await create({ name: '   ', place: pilar })).status).toBe(400);
    expect((await create({ name: 'x'.repeat(41), place: pilar })).status).toBe(400);
    const fuera = await create({
      name: 'Madrid',
      place: { lon: -3.7, lat: 40.4, label: 'Madrid' },
    });
    expect(fuera.status).toBe(400);
    expect(fuera.body.error).toBe('El lugar debe estar en Zaragoza.');
    expect(
      (await create({ name: 'Casa', place: { ...pilar, label: 'x'.repeat(201) } })).status,
    ).toBe(400);
  });

  it('nombre repetido sin distinguir mayúsculas → 409', async () => {
    await create({ name: 'Casa', place: pilar });
    const r = await create({ name: 'CASA', place: pilar });
    expect(r.status).toBe(409);
    expect(r.body.error).toBe('Ya tienes un lugar con ese nombre.');
    const otro = await create({ name: 'Otro', place: pilar });
    const ren = await request(app)
      .patch(`/api/me/places/${otro.body.id}`)
      .set(auth(ana.token))
      .send({ name: 'casa' });
    expect(ren.status).toBe(409);
    // Otra persona sí puede usar el mismo nombre.
    expect((await create({ name: 'Casa', place: pilar }, luis.token)).status).toBe(201);
  });

  it('el undécimo → 409 con el mensaje del límite', async () => {
    for (let i = 0; i < 10; i++)
      expect((await create({ name: `L${i}`, place: pilar })).status).toBe(201);
    const r = await create({ name: 'L10', place: pilar });
    expect(r.status).toBe(409);
    expect(r.body.error).toBe('Solo puedes guardar 10 lugares. Borra alguno para añadir otro.');
  });

  it('9 lugares y dos POST a la vez: quedan 10', async () => {
    for (let i = 0; i < 9; i++) await create({ name: `L${i}`, place: pilar });
    const rs = await Promise.all([
      create({ name: 'A', place: pilar }),
      create({ name: 'B', place: pilar }),
    ]);
    expect(rs.map((r) => r.status).sort()).toEqual([201, 409]);
    expect((await list()).body.places).toHaveLength(10);
  });

  it('otra persona: GET no los ve; PATCH/DELETE → 404 y no cambia nada', async () => {
    const a = await create({ name: 'Casa', place: pilar });
    expect((await list(luis.token)).body.places).toEqual([]);
    const p = await request(app)
      .patch(`/api/me/places/${a.body.id}`)
      .set(auth(luis.token))
      .send({ name: 'Mía' });
    expect(p.status).toBe(404);
    expect(p.body.error).toBe('Lugar no encontrado.');
    expect(
      (await request(app).delete(`/api/me/places/${a.body.id}`).set(auth(luis.token))).status,
    ).toBe(404);
    expect((await list()).body.places[0].name).toBe('Casa');
  });

  it('PATCH sin cambios → 400', async () => {
    const a = await create({ name: 'Casa', place: pilar });
    const r = await request(app).patch(`/api/me/places/${a.body.id}`).set(auth(ana.token)).send({});
    expect(r.status).toBe(400);
  });

  it('id no numérico → 404', async () => {
    expect((await request(app).delete('/api/me/places/abc').set(auth(ana.token))).status).toBe(404);
    expect(
      (await request(app).patch('/api/me/places/1.5').set(auth(ana.token)).send({ name: 'x' }))
        .status,
    ).toBe(404);
  });

  it('al borrar la cuenta se borran sus lugares', async () => {
    await create({ name: 'Casa', place: pilar });
    await db.delete(users).where(eq(users.id, ana.id));
    expect(await db.select().from(savedPlaces)).toHaveLength(0);
  });
});
