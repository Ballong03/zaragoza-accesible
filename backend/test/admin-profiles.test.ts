import { eq, inArray, notInArray } from 'drizzle-orm';
import type { Express } from 'express';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import type { Db } from '../src/db/client.js';
import { mobilityProfiles } from '../src/db/schema.js';
import { closeTestDb, getTestDb, resetDb } from './helpers/db.js';
import { fakeOrs } from './helpers/fake-ors.js';
import { fixture } from './helpers/fixtures.js';
import { makeTestApp, testConfig } from './helpers/test-app.js';
import { newUser } from './helpers/users.js';

const SEEDED = ['silla-ruedas', 'carrito', 'persona-mayor', 'muletas-andador', 'baja-vision'];
let app: Express;
let db: Db;
let admin: { token: string };
beforeAll(async () => {
  ({ app, db } = await makeTestApp());
});
beforeEach(async () => {
  await resetDb(db);
  admin = await newUser(app, db, 'admin');
});
afterEach(async () => {
  await resetDb(db);
  await db.delete(mobilityProfiles).where(notInArray(mobilityProfiles.slug, SEEDED));
  await db
    .update(mobilityProfiles)
    .set({ active: true })
    .where(inArray(mobilityProfiles.slug, SEEDED));
});
afterAll(closeTestDb);

const api = () => ({
  get: () => request(app).get('/api/admin/profiles').set('Authorization', `Bearer ${admin.token}`),
  post: (b: object) =>
    request(app).post('/api/admin/profiles').set('Authorization', `Bearer ${admin.token}`).send(b),
  patch: (id: number, b: object) =>
    request(app)
      .patch(`/api/admin/profiles/${id}`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send(b),
  del: (id: number) =>
    request(app).delete(`/api/admin/profiles/${id}`).set('Authorization', `Bearer ${admin.token}`),
});
const patinete = {
  name: 'Patinete eléctrico',
  icon: '🛴',
  description: 'Sin escalones y con bordillos bajos.',
  settings: { orsProfile: 'wheelchair', maxInclinePct: 8, maxKerbM: 0.04 },
};

describe('/api/admin/profiles', () => {
  it('crea un perfil wheelchair con ajustes y aparece en /api/profiles', async () => {
    const res = await api().post(patinete);
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      slug: 'patinete-electrico',
      active: true,
      usersCount: 0,
      sortOrder: 6,
    });
    const pub = await request(app).get('/api/profiles');
    expect(pub.body.profiles.map((p: { slug: string }) => p.slug)).toContain('patinete-electrico');
  });

  it('guarda la velocidad del perfil (también en uno a pie) y rechaza una fuera de 1–8 km/h', async () => {
    const a = await api().post({
      ...patinete,
      name: 'Patinete lento',
      settings: { ...patinete.settings, speedKmh: 6 },
    });
    expect(a.status).toBe(201);
    expect(a.body.settings.speedKmh).toBe(6);
    const b = await api().post({
      ...patinete,
      name: 'Paseo a pie',
      settings: { orsProfile: 'foot-walking', speedKmh: 4.5 },
    });
    expect(b.body.settings).toEqual({ orsProfile: 'foot-walking', speedKmh: 4.5 });
    expect(
      (
        await api().post({
          ...patinete,
          name: 'Cohete',
          settings: { orsProfile: 'wheelchair', speedKmh: 30 },
        })
      ).status,
    ).toBe(400);
  });

  it('settings no válidos (orsProfile "bici", maxKerbM 0.5) → 400', async () => {
    expect((await api().post({ ...patinete, settings: { orsProfile: 'bici' } })).status).toBe(400);
    expect(
      (await api().post({ ...patinete, settings: { orsProfile: 'wheelchair', maxKerbM: 0.5 } }))
        .status,
    ).toBe(400);
  });

  it('editar los ajustes cambia los parámetros que llegan a ORS', async () => {
    const { body } = await api().post(patinete);
    await api().patch(body.id, {
      settings: { orsProfile: 'wheelchair', maxInclinePct: 3, maxKerbM: 0.02 },
    });
    const ors = fakeOrs({ 'wheelchair+restr': fixture('ors-wheelchair-ok') });
    const app2 = createApp({
      config: testConfig(),
      db: await getTestDb(),
      ors,
      routeRateLimit: 10_000,
    });
    await request(app2)
      .post('/api/routes')
      .send({
        from: { lon: -0.8834, lat: 41.6517 },
        to: { lon: -0.8835, lat: 41.6468 },
        profile: 'patinete-electrico',
      });
    expect(ors.calls[0]!.body.options).toEqual({
      profile_params: { restrictions: { maximum_incline: 3, maximum_sloped_kerb: 0.02 } },
    });
  });

  it('no se puede desactivar ni borrar el último perfil activo → 409', async () => {
    const all = (await api().get()).body.profiles as { id: number; slug: string }[];
    const [keep, ...rest] = all;
    for (const p of rest)
      await db.update(mobilityProfiles).set({ active: false }).where(eq(mobilityProfiles.id, p.id));
    const off = await api().patch(keep!.id, { active: false });
    expect(off.status).toBe(409);
    expect(off.body.error).toBe('Debe quedar al menos un perfil activo.');
    expect((await api().del(keep!.id)).status).toBe(409);
  });

  it('borrar un perfil que tiene un usuario → 409; sin usuarios → 204', async () => {
    const { body } = await api().post(patinete);
    const u = await newUser(app, db);
    await request(app)
      .put('/api/me/mobility')
      .set('Authorization', `Bearer ${u.token}`)
      .send({ profile: 'patinete-electrico' });
    const res = await api().del(body.id);
    expect(res.status).toBe(409);
    expect(res.body.error).toBe('Hay usuarios con este perfil: desactívalo en lugar de borrarlo.');
    expect(
      (await api().get()).body.profiles.find((p: { id: number }) => p.id === body.id).usersCount,
    ).toBe(1);
    const other = await api().post({ ...patinete, name: 'Otro perfil' });
    expect((await api().del(other.body.id)).status).toBe(204);
  });

  it('un usuario normal → 403; id inexistente → 404', async () => {
    const u = await newUser(app, db);
    expect(
      (await request(app).get('/api/admin/profiles').set('Authorization', `Bearer ${u.token}`))
        .status,
    ).toBe(403);
    expect((await api().patch(99999, { name: 'Nada nada' })).status).toBe(404);
  });

  it('desactivar a la vez los dos últimos perfiles activos deja uno activo', async () => {
    const all = (await api().get()).body.profiles as { id: number }[];
    const [a, b, ...rest] = all;
    for (const p of rest)
      await db.update(mobilityProfiles).set({ active: false }).where(eq(mobilityProfiles.id, p.id));
    const res = await Promise.all([
      api().patch(a!.id, { active: false }),
      api().patch(b!.id, { active: false }),
    ]);
    expect(res.map((r) => r.status).sort()).toEqual([200, 409]);
    const active = await db
      .select()
      .from(mobilityProfiles)
      .where(eq(mobilityProfiles.active, true));
    expect(active).toHaveLength(1);
  });
});
