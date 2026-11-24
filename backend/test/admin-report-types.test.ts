import { eq } from 'drizzle-orm';
import type { Express } from 'express';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '../src/db/client.js';
import { reportTypes } from '../src/db/schema.js';
import { closeTestDb, resetDb } from './helpers/db.js';
import { insertReport } from './helpers/reports.js';
import { makeTestApp } from './helpers/test-app.js';
import { newUser } from './helpers/users.js';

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
// Los tipos sembrados se comparten con otros ficheros: se borran los creados aquí y se reactivan los demás.
afterEach(async () => {
  const seeded = [
    'obras',
    'ascensor-averiado',
    'acera-cortada',
    'rampa-danada',
    'bordillo-sin-rebajar',
    'semaforo-sonoro',
    'otro',
  ];
  const all = await db.select().from(reportTypes);
  await resetDb(db);
  for (const t of all) {
    if (!seeded.includes(t.slug)) await db.delete(reportTypes).where(eq(reportTypes.id, t.id));
    else await db.update(reportTypes).set({ active: true }).where(eq(reportTypes.id, t.id));
  }
});
afterAll(closeTestDb);

const api = () => ({
  get: () =>
    request(app).get('/api/admin/report-types').set('Authorization', `Bearer ${admin.token}`),
  post: (b: object) =>
    request(app)
      .post('/api/admin/report-types')
      .set('Authorization', `Bearer ${admin.token}`)
      .send(b),
  patch: (id: number, b: object) =>
    request(app)
      .patch(`/api/admin/report-types/${id}`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send(b),
  del: (id: number) =>
    request(app)
      .delete(`/api/admin/report-types/${id}`)
      .set('Authorization', `Bearer ${admin.token}`),
});
const arbol = { name: 'Árbol caído', icon: '🌳', blocksPath: true, radiusM: 15 };

describe('/api/admin/report-types', () => {
  it('lista todos con el número de avisos', async () => {
    await insertReport(db, { lon: -0.88, lat: 41.65, type: 'obras' });
    const res = await api().get();
    expect(res.status).toBe(200);
    const obras = res.body.types.find((t: { slug: string }) => t.slug === 'obras');
    expect(obras).toMatchObject({ name: 'Obras', reportsCount: 1, active: true, radiusM: 25 });
  });

  it('crear un tipo genera slug único y sortOrder al final', async () => {
    const a = await api().post(arbol);
    expect(a.status).toBe(201);
    expect(a.body).toMatchObject({
      slug: 'arbol-caido',
      name: 'Árbol caído',
      icon: '🌳',
      blocksPath: true,
      radiusM: 15,
      active: true,
      sortOrder: 8,
    });
    const b = await api().post(arbol);
    expect(b.body.slug).toBe('arbol-caido-2');
    expect(b.body.sortOrder).toBe(9);
  });

  it('validación: icono con < o >, radio 150, nombre de 1 carácter → 400', async () => {
    expect((await api().post({ ...arbol, icon: '<b>' })).status).toBe(400);
    expect((await api().post({ ...arbol, radiusM: 150 })).status).toBe(400);
    expect((await api().post({ ...arbol, name: 'A' })).status).toBe(400);
  });

  it('blocksPath false fuerza radiusM 0', async () => {
    const res = await api().post({ ...arbol, blocksPath: false, radiusM: 40 });
    expect(res.body.radiusM).toBe(0);
    const patched = await api().patch(res.body.id, { radiusM: 30 });
    expect(patched.body.radiusM).toBe(0);
  });

  it('editar cambia nombre e icono pero no el slug', async () => {
    const { body } = await api().post(arbol);
    const res = await api().patch(body.id, { name: 'Rama caída', icon: '🌿' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ name: 'Rama caída', icon: '🌿', slug: 'arbol-caido' });
  });

  it('desactivar lo quita de /api/report-types pero sus avisos siguen en /api/reports/active', async () => {
    const r = await insertReport(db, { lon: -0.88, lat: 41.65, type: 'otro', status: 'aceptado' });
    const otro = (await api().get()).body.types.find((t: { slug: string }) => t.slug === 'otro');
    expect((await api().patch(otro.id, { active: false })).body.active).toBe(false);
    const pub = await request(app).get('/api/report-types');
    expect(pub.body.types.map((t: { slug: string }) => t.slug)).not.toContain('otro');
    const active = await request(app).get('/api/reports/active');
    expect(active.body.reports.map((x: { id: string }) => x.id)).toContain(r.id);
  });

  it('borrar sin avisos → 204; con avisos → 409 con el mensaje literal', async () => {
    const { body } = await api().post(arbol);
    expect((await api().del(body.id)).status).toBe(204);
    await insertReport(db, { lon: -0.88, lat: 41.65, type: 'obras' });
    const obras = (await api().get()).body.types.find((t: { slug: string }) => t.slug === 'obras');
    const res = await api().del(obras.id);
    expect(res.status).toBe(409);
    expect(res.body.error).toBe('Este tipo tiene avisos: desactívalo en lugar de borrarlo.');
  });

  it('id inexistente → 404; un usuario normal → 403', async () => {
    expect((await api().patch(99999, { name: 'Nada nada' })).status).toBe(404);
    const u = await newUser(app, db);
    expect(
      (await request(app).get('/api/admin/report-types').set('Authorization', `Bearer ${u.token}`))
        .status,
    ).toBe(403);
  });

  it('un nombre con HTML se guarda tal cual (se escapa al mostrarlo)', async () => {
    const res = await api().post({ ...arbol, name: '<img src=x onerror=1>' });
    expect(res.status).toBe(201);
    expect(res.body.name).toBe('<img src=x onerror=1>');
  });

  it('un tipo que desvía rutas necesita radio de al menos 1 m', async () => {
    expect((await api().post({ ...arbol, radiusM: 0 })).status).toBe(400);
    const { body } = await api().post(arbol);
    expect((await api().patch(body.id, { radiusM: 0 })).status).toBe(400);
  });
});
