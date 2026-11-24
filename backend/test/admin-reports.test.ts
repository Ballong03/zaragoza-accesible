import { eq, sql } from 'drizzle-orm';
import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import type { Db } from '../src/db/client.js';
import { reports, reportTypes, users } from '../src/db/schema.js';
import type { PhotoStorage } from '../src/modules/reports/photo-storage.js';
import { closeTestDb, getTestDb, resetDb } from './helpers/db.js';
import { jpegWithExif } from './helpers/images.js';
import { makeTestApp, testConfig } from './helpers/test-app.js';
import { newUser } from './helpers/users.js';
import { fakeAi, unavailable } from './helpers/fake-ai.js';
import { insertReport } from './helpers/reports.js';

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

describe('stats y edición', () => {
  it('stats cuenta usuarios, bloqueados y avisos por estado incluido revisar', async () => {
    const a = await createReport('Aviso que se acepta');
    const b = await createReport('Aviso que vence ya');
    await createReport('Aviso que queda pendiente');
    await as(admin.token).post(`/api/admin/reports/${a}/accept`);
    await as(admin.token).post(`/api/admin/reports/${b}/accept`);
    await db
      .update(reports)
      .set({ expectedEndDate: sql`CURRENT_DATE - 1` })
      .where(eq(reports.id, b));
    await db.update(users).set({ blocked: true }).where(eq(users.id, author.id));
    const res = await as(admin.token).get('/api/admin/stats');
    expect(res.body).toEqual({
      users: 2,
      blockedUsers: 1,
      reports: { pendiente: 1, aceptado: 2, resuelto: 0, revisar: 1 },
    });
  });

  it('filtro ?type=obras devuelve solo avisos de obras', async () => {
    await createReport('Obras en la acera de enfrente');
    const otro = await request(app)
      .post('/api/reports')
      .set('Authorization', `Bearer ${author.token}`)
      .field('type', 'otro')
      .field('lon', '-0.8781')
      .field('lat', '41.6566')
      .field('description', 'Otro problema distinto');
    expect(otro.status).toBe(201);
    const res = await as(admin.token).get('/api/admin/reports?status=pendiente&type=obras');
    expect(res.body.reports.map((r: { type: { slug: string } }) => r.type.slug)).toEqual(['obras']);
  });

  it('editar descripción, tipo y fecha de un aviso aceptado', async () => {
    const id = await createReport();
    await as(admin.token).post(`/api/admin/reports/${id}/accept`);
    const end = addDays(today(), 10);
    const res = await request(app)
      .patch(`/api/admin/reports/${id}`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        type: 'acera-cortada',
        description: 'Acera cortada por una zanja',
        expectedEndDate: end,
      });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      status: 'aceptado',
      description: 'Acera cortada por una zanja',
      expectedEndDate: end,
      type: { slug: 'acera-cortada' },
    });
    expect(res.body.author.id).toBe(author.id);
    const cleared = await request(app)
      .patch(`/api/admin/reports/${id}`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ expectedEndDate: null });
    expect(cleared.body.expectedEndDate).toBeNull();
  });

  it('editar un resuelto → 409; tipo inexistente → 400; fecha inexistente → 400; descripción corta → 400', async () => {
    const id = await createReport();
    const patch = (b: object) =>
      request(app)
        .patch(`/api/admin/reports/${id}`)
        .set('Authorization', `Bearer ${admin.token}`)
        .send(b);
    expect((await patch({ type: 'ovni' })).status).toBe(400);
    expect((await patch({ expectedEndDate: '2030-02-30' })).status).toBe(400);
    expect((await patch({ description: 'corta' })).status).toBe(400);
    await as(admin.token).post(`/api/admin/reports/${id}/accept`);
    await as(admin.token).post(`/api/admin/reports/${id}/resolve`);
    const res = await patch({ description: 'Ya está arreglado del todo' });
    expect(res.status).toBe(409);
    expect(res.body.error).toBe('Los avisos resueltos no se pueden editar.');
  });

  it('se puede editar un aviso cuyo tipo está desactivado si no se cambia el tipo', async () => {
    const id = await createReport();
    await as(admin.token).post(`/api/admin/reports/${id}/accept`);
    await db.update(reportTypes).set({ active: false }).where(eq(reportTypes.slug, 'obras'));
    try {
      const patch = (b: object) =>
        request(app)
          .patch(`/api/admin/reports/${id}`)
          .set('Authorization', `Bearer ${admin.token}`)
          .send(b);
      expect(
        (await patch({ type: 'obras', description: 'Obras ampliadas a toda la calle' })).status,
      ).toBe(200);
      expect((await patch({ type: 'otro' })).status).toBe(200);
      expect((await patch({ type: 'obras' })).status).toBe(400);
    } finally {
      await db.update(reportTypes).set({ active: true }).where(eq(reportTypes.slug, 'obras'));
    }
  });

  it('un aviso con fecha ya vencida se puede editar si se reenvía la misma fecha', async () => {
    const id = await createReport();
    await as(admin.token).post(`/api/admin/reports/${id}/accept`);
    await db
      .update(reports)
      .set({ expectedEndDate: sql`CURRENT_DATE - 2` })
      .where(eq(reports.id, id));
    const rows = (await db.execute(sql`SELECT to_char(CURRENT_DATE - 2, 'YYYY-MM-DD') AS d`))
      .rows as { d: string }[];
    const d = rows[0]!.d;
    const res = await request(app)
      .patch(`/api/admin/reports/${id}`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ description: 'Descripción corregida del aviso', expectedEndDate: d });
    expect(res.status).toBe(200);
  });

  it('el filtro por tipo también se aplica en la pestaña revisar', async () => {
    const id = await createReport();
    await as(admin.token).post(`/api/admin/reports/${id}/accept`);
    await db
      .update(reports)
      .set({ expectedEndDate: sql`CURRENT_DATE - 1` })
      .where(eq(reports.id, id));
    expect(
      (await as(admin.token).get('/api/admin/reports?status=revisar&type=obras')).body.reports,
    ).toHaveLength(1);
    expect(
      (await as(admin.token).get('/api/admin/reports?status=revisar&type=otro')).body.reports,
    ).toHaveLength(0);
  });
});

describe('sugerencias de la IA en la cola', () => {
  const north = (m: number) => 41.6566 + m / 111_320;
  /** Crea un aviso y espera a que termine su análisis en segundo plano (para no pisarse con él). */
  async function createSettled() {
    const id = await createReport();
    await vi.waitFor(async () => {
      const r = await db.query.reports.findFirst({ where: eq(reports.id, id) });
      expect(r!.aiStatus).not.toBe('pendiente');
    });
    return id;
  }

  it('la cola incluye ai con duplicados resueltos (tipo, descripción, estado, distancia) y el tipo sugerido', async () => {
    const dup = await insertReport(db, {
      lon: -0.8781,
      lat: north(30),
      description: 'Valla ya avisada',
      status: 'aceptado',
    });
    const id = await createSettled();
    await db
      .update(reports)
      .set({
        aiStatus: 'hecho',
        aiAnalysis: {
          suggestedType: 'acera-cortada',
          summary: 'Valla en la acera',
          duplicates: [dup.id],
          suspicious: { flag: false, reasons: [] },
        },
      })
      .where(eq(reports.id, id));
    const res = await as(admin.token).get('/api/admin/reports?status=pendiente');
    const r = res.body.reports.find((x: { id: string }) => x.id === id);
    expect(r.ai.status).toBe('hecho');
    expect(r.ai.summary).toBe('Valla en la acera');
    expect(r.ai.suggestedType).toMatchObject({
      slug: 'acera-cortada',
      name: expect.any(String),
      icon: expect.any(String),
    });
    expect(r.ai.duplicates).toHaveLength(1);
    expect(r.ai.duplicates[0]).toMatchObject({
      id: dup.id,
      description: 'Valla ya avisada',
      status: 'aceptado',
      typeName: 'Obras',
    });
    expect(r.ai.duplicates[0].distanceM).toBeGreaterThan(25);
    expect(r.ai.duplicates[0].distanceM).toBeLessThan(35);
  });

  it('un duplicado borrado se omite', async () => {
    const dup = await insertReport(db, { lon: -0.8781, lat: north(10), status: 'aceptado' });
    const id = await createSettled();
    await db
      .update(reports)
      .set({
        aiStatus: 'hecho',
        aiAnalysis: {
          suggestedType: null,
          summary: 's',
          duplicates: [dup.id],
          suspicious: { flag: false, reasons: [] },
        },
      })
      .where(eq(reports.id, id));
    await db.delete(reports).where(eq(reports.id, dup.id));
    const res = await as(admin.token).get('/api/admin/reports?status=pendiente');
    expect(res.body.reports.find((x: { id: string }) => x.id === id).ai.duplicates).toEqual([]);
  });

  it('sin análisis, ai tiene status null y campos vacíos', async () => {
    const id = await createSettled();
    await db
      .update(reports)
      .set({ aiStatus: null, aiAnalysis: null, aiAnalyzedAt: null })
      .where(eq(reports.id, id));
    const res = await as(admin.token).get('/api/admin/reports?status=pendiente');
    expect(res.body.reports.find((x: { id: string }) => x.id === id).ai).toEqual({
      status: null,
      analyzedAt: null,
      suggestedType: null,
      summary: null,
      duplicates: [],
      suspicious: { flag: false, reasons: [] },
    });
  });

  it('POST /:id/analyze reanaliza y devuelve el aviso', async () => {
    const id = await createSettled();
    const res = await as(admin.token).post(`/api/admin/reports/${id}/analyze`);
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(id);
    expect(res.body.ai.status).toBe('hecho');
    expect(res.body.ai.summary).toBe('Resumen de prueba');
  });

  it('POST /:id/analyze con IA no disponible → 503 con el texto', async () => {
    const { app: offApp } = await makeTestApp({ ai: fakeAi({ analysis: unavailable() }) });
    const id = await createSettled();
    const res = await request(offApp)
      .post(`/api/admin/reports/${id}/analyze`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(res.status).toBe(503);
    expect(res.body.error).toBe('La IA no está disponible ahora. Inténtalo más tarde.');
  });

  it('POST /:id/analyze no admin → 403; inexistente → 404', async () => {
    const id = await createSettled();
    expect((await as(author.token).post(`/api/admin/reports/${id}/analyze`)).status).toBe(403);
    const nf = await as(admin.token).post(
      '/api/admin/reports/00000000-0000-0000-0000-000000000000/analyze',
    );
    expect(nf.status).toBe(404);
    expect(nf.body.error).toBe('Aviso no encontrado.');
  });
});
