import { readdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { eq } from 'drizzle-orm';
import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import type { Db } from '../src/db/client.js';
import { reports, users } from '../src/db/schema.js';
import { closeTestDb, getTestDb, resetDb } from './helpers/db.js';
import { fakeAi, unavailable } from './helpers/fake-ai.js';
import { jpegWithExif } from './helpers/images.js';
import { makeTestApp, TEST_PHOTOS_DIR, testConfig } from './helpers/test-app.js';
import { newUser } from './helpers/users.js';

let app: Express;
let db: Db;
let jpg: Buffer;
beforeAll(async () => {
  ({ app, db } = await makeTestApp());
  jpg = await jpegWithExif(800, 600);
});
beforeEach(async () => {
  await resetDb(db);
  rmSync(path.join(TEST_PHOTOS_DIR, 'reports'), { recursive: true, force: true });
});
afterAll(closeTestDb);

const pilar = { lon: -0.8781, lat: 41.6566 };
function post(
  token: string | null,
  fields: Record<string, string>,
  photo?: Buffer,
  filename = 'foto.jpg',
) {
  let r = request(app).post('/api/reports');
  if (token) r = r.set('Authorization', `Bearer ${token}`);
  for (const [k, v] of Object.entries(fields)) r = r.field(k, v);
  if (photo) r = r.attach('photo', photo, { filename, contentType: 'image/jpeg' });
  return r;
}
const valid = {
  type: 'obras',
  lon: String(pilar.lon),
  lat: String(pilar.lat),
  description: 'Valla de obras en la acera',
};
const photosOnDisk = () => {
  try {
    return readdirSync(path.join(TEST_PHOTOS_DIR, 'reports'));
  } catch {
    return [];
  }
};

describe('análisis de IA al crear', () => {
  async function createWith(ai: ReturnType<typeof fakeAi>) {
    const { app: a } = await makeTestApp({ ai });
    const u = await newUser(a, db);
    const res = await request(a)
      .post('/api/reports')
      .set('Authorization', `Bearer ${u.token}`)
      .field('type', 'obras')
      .field('lon', '-0.8781')
      .field('lat', '41.6566')
      .field('description', 'Valla de obras en la acera');
    return res;
  }
  const aiStatusOf = async (id: string) =>
    (await db.query.reports.findFirst({ where: eq(reports.id, id) }))!.aiStatus;

  it('crear un aviso lanza el análisis y deja ai_status hecho', async () => {
    const ai = fakeAi();
    const res = await createWith(ai);
    expect(res.status).toBe(201);
    await vi.waitFor(async () => expect(await aiStatusOf(res.body.id)).toBe('hecho'));
    expect(ai.calls[0]!.op).toBe('analyzeReport');
  });

  it('crear un aviso responde 201 aunque la IA falle (429) y queda ai_status error', async () => {
    const res = await createWith(fakeAi({ analysis: unavailable() }));
    expect(res.status).toBe(201);
    await vi.waitFor(async () => expect(await aiStatusOf(res.body.id)).toBe('error'));
  });
});

describe('POST /api/reports', () => {
  it('crea un aviso pendiente con foto y lo devuelve sin datos del autor', async () => {
    const { token } = await newUser(app, db);
    const res = await post(token, valid, jpg);
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      status: 'pendiente',
      hasPhoto: true,
      description: 'Valla de obras en la acera',
      lon: pilar.lon,
      lat: pilar.lat,
      type: { slug: 'obras', name: 'Obras', icon: '🚧', blocksPath: true },
      expectedEndDate: null,
    });
    expect(res.body.userId).toBeUndefined();
    expect(res.body.photoPath).toBeUndefined();
    expect(photosOnDisk()).toHaveLength(1);
  });

  it('crea un aviso sin foto', async () => {
    const { token } = await newUser(app, db);
    const res = await post(token, valid);
    expect(res.status).toBe(201);
    expect(res.body.hasPhoto).toBe(false);
  });

  it('rechaza una foto de 6 MB o un PDF renombrado a .jpg con 400 y no guarda nada', async () => {
    const { token } = await newUser(app, db);
    const big = await post(token, valid, Buffer.alloc(6 * 1024 * 1024, 1));
    expect(big.status).toBe(400);
    expect(big.body.error).toBe('La foto debe ser JPG, PNG o WEBP de hasta 5 MB.');
    const pdf = await post(token, valid, Buffer.from('%PDF-1.4 no soy una foto'));
    expect(pdf.status).toBe(400);
    expect(await db.select().from(reports)).toHaveLength(0);
    expect(photosOnDisk()).toHaveLength(0);
  });

  it('rechaza ubicación fuera de Zaragoza, tipo desconocido y descripción corta con 400', async () => {
    const { token } = await newUser(app, db);
    const out = await post(token, { ...valid, lon: '-3.70', lat: '40.41' });
    expect(out.body.error).toBe('El aviso debe estar dentro de Zaragoza.');
    const type = await post(token, { ...valid, type: 'ovni' });
    expect(type.body.error).toBe('Tipo de aviso no válido.');
    const short = await post(token, { ...valid, description: '  corta  ' });
    expect(short.status).toBe(400);
    expect(short.body.details).toHaveProperty('description');
  });

  it('sin sesión → 401; usuario bloqueado → 403', async () => {
    expect((await post(null, valid)).status).toBe(401);
    const { token, id } = await newUser(app, db);
    await db.update(users).set({ blocked: true }).where(eq(users.id, id));
    expect((await post(token, valid)).status).toBe(403);
  });

  it('un multipart cortado ("Unexpected end of form") → 400, no 500', async () => {
    const { token } = await newUser(app, db);
    const res = await request(app)
      .post('/api/reports')
      .set('Authorization', `Bearer ${token}`)
      .set('Content-Type', 'multipart/form-data; boundary=x')
      .send('--x\r\nContent-Disposition: form-data; name="type"\r\n\r\nobras');
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('La foto debe ser JPG, PNG o WEBP de hasta 5 MB.');
  });

  it('supera el límite de avisos → 429', async () => {
    const limited = createApp({
      config: testConfig(),
      db: await getTestDb(),
      reportRateLimit: 2,
      authRateLimit: 10_000,
    });
    const { token } = await newUser(app, db);
    const send = () =>
      request(limited)
        .post('/api/reports')
        .set('Authorization', `Bearer ${token}`)
        .field('type', 'obras')
        .field('lon', '-0.88')
        .field('lat', '41.65')
        .field('description', 'Valla de obras aquí');
    await send();
    await send();
    expect((await send()).status).toBe(429);
  });
});

describe('GET /api/reports/mine y /active', () => {
  it('mine devuelve solo los avisos del usuario, del más nuevo al más antiguo', async () => {
    const ana = await newUser(app, db);
    const luis = await newUser(app, db);
    await post(ana.token, { ...valid, description: 'Primero de Ana aquí' });
    await post(luis.token, { ...valid, description: 'Aviso de Luis aquí' });
    await post(ana.token, { ...valid, description: 'Segundo de Ana aquí' });
    const res = await request(app)
      .get('/api/reports/mine')
      .set('Authorization', `Bearer ${ana.token}`);
    expect(res.body.reports.map((r: { description: string }) => r.description)).toEqual([
      'Segundo de Ana aquí',
      'Primero de Ana aquí',
    ]);
    expect((await request(app).get('/api/reports/mine')).status).toBe(401);
  });

  it('active devuelve solo los aceptados (sin sesión)', async () => {
    const { token } = await newUser(app, db);
    const a = await post(token, { ...valid, description: 'Este se acepta ya' });
    await post(token, { ...valid, description: 'Este sigue pendiente' });
    await db.update(reports).set({ status: 'aceptado' }).where(eq(reports.id, a.body.id));
    const res = await request(app).get('/api/reports/active');
    expect(res.status).toBe(200);
    expect(res.body.reports.map((r: { description: string }) => r.description)).toEqual([
      'Este se acepta ya',
    ]);
  });
});

describe('GET /api/reports/:id/photo', () => {
  it('foto de aviso pendiente: autor 200, admin 200, otro usuario 404, anónimo 404', async () => {
    const author = await newUser(app, db);
    const other = await newUser(app, db);
    const admin = await newUser(app, db, 'admin');
    const { body } = await post(author.token, valid, jpg);
    const get = (t?: string) => {
      const r = request(app).get(`/api/reports/${body.id}/photo`);
      return t ? r.set('Authorization', `Bearer ${t}`) : r;
    };
    expect((await get(author.token)).status).toBe(200);
    expect((await get(admin.token)).status).toBe(200);
    const o = await get(other.token);
    expect(o.status).toBe(404);
    expect(o.body.error).toBe('Foto no encontrada.');
    expect((await get()).status).toBe(404);
  });

  it('foto de aviso aceptado: anónimo 200 con image/webp y Cache-Control private', async () => {
    const { token } = await newUser(app, db);
    const { body } = await post(token, valid, jpg);
    await db.update(reports).set({ status: 'aceptado' }).where(eq(reports.id, body.id));
    const res = await request(app).get(`/api/reports/${body.id}/photo`);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('image/webp');
    expect(res.headers['cache-control']).toBe('private, max-age=300');
  });

  it('aviso sin foto, id inexistente o no uuid → 404', async () => {
    const { token } = await newUser(app, db);
    const { body } = await post(token, valid);
    await db.update(reports).set({ status: 'aceptado' }).where(eq(reports.id, body.id));
    expect((await request(app).get(`/api/reports/${body.id}/photo`)).status).toBe(404);
    expect(
      (await request(app).get('/api/reports/00000000-0000-4000-8000-000000000000/photo')).status,
    ).toBe(404);
    expect((await request(app).get('/api/reports/abc/photo')).status).toBe(404);
  });
});
