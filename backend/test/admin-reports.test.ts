import { eq, sql } from 'drizzle-orm';
import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import type { Db } from '../src/db/client.js';
import { reports, users } from '../src/db/schema.js';
import type { PhotoStorage } from '../src/modules/reports/photo-storage.js';
import { closeTestDb, getTestDb, resetDb } from './helpers/db.js';
import { jpegWithExif } from './helpers/images.js';
import { makeTestApp, testConfig } from './helpers/test-app.js';
import { newUser } from './helpers/users.js';

let app: Express;
let db: Db;
let admin: { token: string; id: string };
let author: { token: string; id: string };
beforeAll(async () => {
  ({ app, db } = await makeTestApp());
});
beforeEach(async () => {
  await resetDb(db);
  admin = await newUser(app, db, 'admin');
  author = await newUser(app, db);
});
afterAll(closeTestDb);

async function createReport(
  description = 'Valla de obras en la acera',
  photo?: Buffer,
  onApp = app,
) {
  let r = request(onApp)
    .post('/api/reports')
    .set('Authorization', `Bearer ${author.token}`)
    .field('type', 'obras')
    .field('lon', '-0.8781')
    .field('lat', '41.6566')
    .field('description', description);
  if (photo) r = r.attach('photo', photo, { filename: 'f.jpg', contentType: 'image/jpeg' });
  return (await r).body.id as string;
}
const as = (token: string) => ({
  get: (url: string) => request(app).get(url).set('Authorization', `Bearer ${token}`),
  post: (url: string, body: object = {}) =>
    request(app).post(url).set('Authorization', `Bearer ${token}`).send(body),
  del: (url: string) => request(app).delete(url).set('Authorization', `Bearer ${token}`),
});
const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });
const addDays = (d: string, n: number) => {
  const t = new Date(`${d}T12:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
};

describe('/api/admin/reports', () => {
  it('la cola pendiente va del más antiguo al más nuevo e incluye autor y rejectedReports', async () => {
    await createReport('Primer aviso pendiente');
    await createReport('Segundo aviso pendiente');
    await db.update(users).set({ rejectedReports: 2 }).where(eq(users.id, author.id));
    const res = await as(admin.token).get('/api/admin/reports?status=pendiente');
    expect(res.status).toBe(200);
    expect(res.body.reports.map((r: { description: string }) => r.description)).toEqual([
      'Primer aviso pendiente',
      'Segundo aviso pendiente',
    ]);
    expect(res.body.reports[0].author).toEqual({
      id: author.id,
      name: 'Persona',
      email: expect.any(String),
      rejectedReports: 2,
    });
  });

  it('aceptar con fecha de fin pasa a aceptado y aparece en /api/reports/active', async () => {
    const id = await createReport();
    const end = addDays(today(), 7);
    const res = await as(admin.token).post(`/api/admin/reports/${id}/accept`, {
      expectedEndDate: end,
    });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'aceptado', expectedEndDate: end });
    expect(res.body.acceptedAt).toEqual(expect.any(String));
    const active = await request(app).get('/api/reports/active');
    expect(active.body.reports.map((r: { id: string }) => r.id)).toEqual([id]);
  });

  it('aceptar con fecha pasada → 400', async () => {
    const id = await createReport();
    const res = await as(admin.token).post(`/api/admin/reports/${id}/accept`, {
      expectedEndDate: addDays(today(), -1),
    });
    expect(res.status).toBe(400);
  });

  it('aceptar con fecha inexistente 2026-02-30 → 400 "La fecha no existe."', async () => {
    const id = await createReport();
    const res = await as(admin.token).post(`/api/admin/reports/${id}/accept`, {
      expectedEndDate: '2030-02-30',
    });
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).toContain('La fecha no existe.');
  });

  it('aceptar dos veces → la segunda 409', async () => {
    const id = await createReport();
    await as(admin.token).post(`/api/admin/reports/${id}/accept`);
    const again = await as(admin.token).post(`/api/admin/reports/${id}/accept`);
    expect(again.status).toBe(409);
    expect(again.body.error).toBe('Este aviso ya no está pendiente.');
  });

  it('rechazar borra el aviso y su foto y suma 1 a rejected_reports del autor', async () => {
    const id = await createReport('Aviso falso con foto', await jpegWithExif(400, 300));
    const res = await as(admin.token).post(`/api/admin/reports/${id}/reject`);
    expect(res.status).toBe(204);
    expect(await db.select().from(reports)).toHaveLength(0);
    const [u] = await db.select().from(users).where(eq(users.id, author.id));
    expect(u!.rejectedReports).toBe(1);
    const mine = await as(author.token).get('/api/reports/mine');
    expect(mine.body.reports).toEqual([]);
  });

  it('rechazar un aviso ya aceptado → 409 y el aviso sigue existiendo', async () => {
    const id = await createReport();
    await as(admin.token).post(`/api/admin/reports/${id}/accept`);
    const res = await as(admin.token).post(`/api/admin/reports/${id}/reject`);
    expect(res.status).toBe(409);
    expect(await db.select().from(reports)).toHaveLength(1);
    const [u] = await db.select().from(users).where(eq(users.id, author.id));
    expect(u!.rejectedReports).toBe(0);
  });

  it('si borrar la foto falla, el rechazo responde 204 y el aviso no existe', async () => {
    const failing: PhotoStorage = {
      save: async () => 'reports/00000000-0000-4000-8000-000000000001.webp',
      read: async () => null,
      remove: async () => {
        throw new Error('Storage caído');
      },
    };
    const app2 = createApp({
      config: testConfig(),
      db: await getTestDb(),
      photos: failing,
      authRateLimit: 10_000,
      reportRateLimit: 10_000,
    });
    const id = await createReport(
      'Aviso con foto en storage roto',
      await jpegWithExif(400, 300),
      app2,
    );
    const res = await request(app2)
      .post(`/api/admin/reports/${id}/reject`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(res.status).toBe(204);
    expect(await db.select().from(reports)).toHaveLength(0);
  });

  it('resolver solo avisos aceptados; resuelto desaparece de /active', async () => {
    const id = await createReport();
    expect((await as(admin.token).post(`/api/admin/reports/${id}/resolve`)).body.error).toBe(
      'Solo se pueden resolver avisos aceptados.',
    );
    await as(admin.token).post(`/api/admin/reports/${id}/accept`);
    const res = await as(admin.token).post(`/api/admin/reports/${id}/resolve`);
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('resuelto');
    expect((await request(app).get('/api/reports/active')).body.reports).toEqual([]);
  });

  it('filtro revisar devuelve aceptados con fecha de fin anterior a hoy', async () => {
    const vencido = await createReport('Obras que ya debían acabar');
    const vigente = await createReport('Obras que siguen en curso');
    await as(admin.token).post(`/api/admin/reports/${vencido}/accept`);
    await as(admin.token).post(`/api/admin/reports/${vigente}/accept`, {
      expectedEndDate: addDays(today(), 3),
    });
    await db
      .update(reports)
      .set({ expectedEndDate: sql`CURRENT_DATE - 2` })
      .where(eq(reports.id, vencido));
    const res = await as(admin.token).get('/api/admin/reports?status=revisar');
    expect(res.body.reports.map((r: { id: string }) => r.id)).toEqual([vencido]);
  });

  it('DELETE borra en cualquier estado sin tocar rejected_reports', async () => {
    const id = await createReport();
    await as(admin.token).post(`/api/admin/reports/${id}/accept`);
    expect((await as(admin.token).del(`/api/admin/reports/${id}`)).status).toBe(204);
    expect(await db.select().from(reports)).toHaveLength(0);
    const [u] = await db.select().from(users).where(eq(users.id, author.id));
    expect(u!.rejectedReports).toBe(0);
  });

  it('un usuario normal recibe 403 en todas las rutas', async () => {
    const id = await createReport();
    const u = as(author.token);
    expect((await u.get('/api/admin/reports?status=pendiente')).status).toBe(403);
    expect((await u.post(`/api/admin/reports/${id}/accept`)).status).toBe(403);
    expect((await u.post(`/api/admin/reports/${id}/reject`)).status).toBe(403);
    expect((await u.del(`/api/admin/reports/${id}`)).status).toBe(403);
  });

  it('id que no es uuid o inexistente → 404; status desconocido → 400', async () => {
    expect((await as(admin.token).post('/api/admin/reports/abc/accept')).status).toBe(404);
    const missing = await as(admin.token).post(
      '/api/admin/reports/00000000-0000-4000-8000-000000000000/reject',
    );
    expect(missing.status).toBe(404);
    expect(missing.body.error).toBe('Aviso no encontrado.');
    expect((await as(admin.token).get('/api/admin/reports?status=raro')).status).toBe(400);
  });
});
