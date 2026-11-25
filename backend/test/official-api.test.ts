import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import type { Db } from '../src/db/client.js';
import { officialFeatures } from '../src/db/schema.js';
import { closeTestDb, getTestDb, resetDb } from './helpers/db.js';
import { fixture } from './helpers/fixtures.js';
import { testConfig } from './helpers/test-app.js';
import { newUser } from './helpers/users.js';

let app: Express;
let db: Db;
/** Simula las tres fuentes del Ayuntamiento con los recortes reales. */
const officialFetch = vi.fn(async (u: string) => {
  const name = u.includes('incidencia')
    ? 'zgz-obras'
    : u.includes('aparcamiento')
      ? 'zgz-pmr'
      : 'zgz-aseos';
  return new Response(JSON.stringify(fixture(name)), { status: 200 });
}) as unknown as typeof fetch;

beforeAll(async () => {
  db = await getTestDb();
  app = createApp({ config: testConfig(), db, authRateLimit: 10_000, officialFetch });
});
beforeEach(async () => resetDb(db));
afterAll(closeTestDb);

describe('/api/official-layers', () => {
  it('lista las tres capas con count y fechas; sin sincronizar, syncedAt null y count 0', async () => {
    const res = await request(app).get('/api/official-layers');
    expect(res.status).toBe(200);
    expect(res.body.layers.map((l: { slug: string }) => l.slug)).toEqual([
      'obras',
      'aparcamiento-pmr',
      'aseos',
    ]);
    expect(res.body.layers[0]).toMatchObject({
      name: 'Obras y cortes',
      count: 0,
      syncedAt: null,
      sourceUpdatedAt: null,
      lastError: null,
      sourceUrl: expect.stringContaining('zaragoza.es'),
    });
  });

  it('tras sincronizar, features devuelve los puntos con Cache-Control public, max-age=3600', async () => {
    const admin = await newUser(app, db, 'admin');
    await request(app)
      .post('/api/admin/official/sync')
      .set('Authorization', `Bearer ${admin.token}`);
    const layers = (await request(app).get('/api/official-layers')).body.layers;
    expect(layers.find((l: { slug: string }) => l.slug === 'aseos')).toMatchObject({
      count: 3,
      syncedAt: expect.any(String),
    });
    const res = await request(app).get('/api/official-layers/aseos/features');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('public, max-age=3600');
    expect(res.body.features).toHaveLength(3);
    expect(res.body.features[0]).toEqual({
      id: expect.any(Number),
      lon: expect.any(Number),
      lat: expect.any(Number),
      title: expect.any(String),
      address: expect.any(String),
      properties: expect.any(Object),
      line: null,
    });
  });

  it('una obra cuyo fin ya pasó no se devuelve aunque siga en la tabla', async () => {
    const vigente = { tipo: 'Obras', fin: '2099-01-01', inicio: '2026-01-01' };
    const pasada = { tipo: 'Obras', fin: '2020-01-01', inicio: '2019-01-01' };
    await db.insert(officialFeatures).values([
      {
        layerSlug: 'obras',
        sourceId: 'a',
        location: { x: -0.88, y: 41.65 },
        title: 'Vigente',
        properties: vigente,
      },
      {
        layerSlug: 'obras',
        sourceId: 'b',
        location: { x: -0.88, y: 41.65 },
        title: 'Terminada',
        properties: pasada,
      },
      {
        layerSlug: 'obras',
        sourceId: 'c',
        location: { x: -0.88, y: 41.65 },
        title: 'Sin fecha',
        properties: { tipo: 'Obras', fin: null },
      },
    ]);
    const res = await request(app).get('/api/official-layers/obras/features');
    expect(res.body.features.map((f: { title: string }) => f.title).sort()).toEqual([
      'Sin fecha',
      'Vigente',
    ]);
    const layers = (await request(app).get('/api/official-layers')).body.layers;
    expect(layers[0].count).toBe(2);
  });

  it('slug desconocido → 404 «Capa no encontrada.»', async () => {
    const res = await request(app).get('/api/official-layers/fuentes/features');
    expect(res.status).toBe(404);
    expect(res.body.error).toBe('Capa no encontrada.');
  });

  it('POST /api/admin/official/sync: admin 200 con results; usuario 403; sin sesión 401', async () => {
    const admin = await newUser(app, db, 'admin');
    const user = await newUser(app, db);
    const ok = await request(app)
      .post('/api/admin/official/sync')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(ok.status).toBe(200);
    expect(ok.body.results.map((r: { slug: string; ok: boolean }) => [r.slug, r.ok])).toEqual([
      ['obras', true],
      ['aparcamiento-pmr', true],
      ['aseos', true],
    ]);
    expect(
      (
        await request(app)
          .post('/api/admin/official/sync')
          .set('Authorization', `Bearer ${user.token}`)
      ).status,
    ).toBe(403);
    expect((await request(app).post('/api/admin/official/sync')).status).toBe(401);
  });
});

describe('/api/official-works', () => {
  const insert = (
    sourceId: string,
    properties: Record<string, unknown>,
    extra: Partial<typeof officialFeatures.$inferInsert> = {},
  ) =>
    db.insert(officialFeatures).values({
      layerSlug: 'obras',
      sourceId,
      location: { x: -0.88, y: 41.65 },
      title: `Obra ${sourceId}`,
      address: `Calle ${sourceId}`,
      properties,
      ...extra,
    });

  it('GET /api/official-works devuelve las obras activas con forma de aviso, sin cortes de agua ni terminadas, con Cache-Control public, max-age=600', async () => {
    await insert(
      '1',
      { tipo: 'Afecciones Importantes', tramo: 'Entre A y B', motivo: 'Aceras', fin: '2099-01-01' },
      {
        line: {
          type: 'LineString',
          coordinates: [
            [-0.88, 41.65],
            [-0.881, 41.651],
          ],
        },
      },
    );
    await insert('2', { tipo: 'Cortes de Agua', fin: '2099-01-01' });
    await insert('3', { tipo: 'Cortes de Tráfico', fin: '2020-01-01' });
    await db
      .insert(officialFeatures)
      .values({
        layerSlug: 'aseos',
        sourceId: 'x',
        location: { x: -0.88, y: 41.65 },
        title: 'Aseo',
        properties: {},
      });
    const res = await request(app).get('/api/official-works');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('public, max-age=600');
    expect(res.body.works).toHaveLength(1);
    expect(res.body.works[0]).toEqual({
      id: 'zgz-1',
      source: 'ayuntamiento',
      lon: -0.88,
      lat: 41.65,
      title: 'Obra 1',
      address: 'Calle 1',
      description: 'Entre A y B · Aceras',
      line: {
        type: 'LineString',
        coordinates: [
          [-0.88, 41.65],
          [-0.881, 41.651],
        ],
      },
      expectedEndDate: '2099-01-01',
      type: { slug: 'obras', name: 'Obras', icon: '🚧', blocksPath: true },
      properties: {
        tipo: 'Afecciones Importantes',
        tramo: 'Entre A y B',
        motivo: 'Aceras',
        fin: '2099-01-01',
      },
    });
  });

  it('description junta tramo y motivo con « · », o usa el título si no hay; expectedEndDate es properties.fin', async () => {
    await insert('1', { tipo: 'Obras', motivo: 'Solo motivo', fin: null });
    await insert('2', { tipo: 'Obras' });
    const works = (await request(app).get('/api/official-works')).body.works;
    expect(works.map((w: { description: string }) => w.description)).toEqual([
      'Solo motivo',
      'Obra 2',
    ]);
    expect(works[0].expectedEndDate).toBeNull();
  });
});
