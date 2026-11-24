import { eq, sql } from 'drizzle-orm';
import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '../src/db/client.js';
import { geog, pointGeog } from '../src/db/geo.js';
import { reports, reportTypes, users } from '../src/db/schema.js';
import { closeTestDb, resetDb } from './helpers/db.js';
import { makeTestApp } from './helpers/test-app.js';

let app: Express;
let db: Db;
beforeAll(async () => {
  ({ app, db } = await makeTestApp());
});
beforeEach(() => resetDb(db));
afterAll(closeTestDb);

async function insertUser() {
  const [u] = await db
    .insert(users)
    .values({ name: 'Ana', email: `ana${Date.now()}@mail.com`, passwordHash: 'x' })
    .returning();
  return u!;
}
async function obrasId() {
  const t = await db.query.reportTypes.findFirst({ where: eq(reportTypes.slug, 'obras') });
  return t!.id;
}

describe('report types', () => {
  it('GET /api/report-types devuelve los 7 tipos sembrados en orden', async () => {
    const res = await request(app).get('/api/report-types');
    expect(res.status).toBe(200);
    expect(res.body.types.map((t: { slug: string }) => t.slug)).toEqual([
      'obras',
      'ascensor-averiado',
      'acera-cortada',
      'rampa-danada',
      'bordillo-sin-rebajar',
      'semaforo-sonoro',
      'otro',
    ]);
    expect(res.body.types[0]).toEqual({
      slug: 'obras',
      name: 'Obras',
      icon: '🚧',
      blocksPath: true,
    });
    expect(res.body.types[6].blocksPath).toBe(false);
  });

  it('no incluye tipos inactivos', async () => {
    await db.update(reportTypes).set({ active: false }).where(eq(reportTypes.slug, 'otro'));
    try {
      expect((await request(app).get('/api/report-types')).body.types).toHaveLength(6);
    } finally {
      await db.update(reportTypes).set({ active: true }).where(eq(reportTypes.slug, 'otro'));
    }
  });
});

describe('tabla reports', () => {
  it('al borrar un usuario sus avisos quedan con userId null', async () => {
    const u = await insertUser();
    const [r] = await db
      .insert(reports)
      .values({
        userId: u.id,
        typeId: await obrasId(),
        location: { x: -0.88, y: 41.65 },
        description: 'Obras en la acera',
      })
      .returning();
    expect(r!.status).toBe('pendiente');
    await db.delete(users).where(eq(users.id, u.id));
    const after = await db.query.reports.findFirst({ where: eq(reports.id, r!.id) });
    expect(after?.userId).toBeNull();
  });

  it('la columna location guarda lon/lat y ST_DWithin funciona en metros', async () => {
    const typeId = await obrasId();
    // ~20 m y ~200 m al este de (-0.88, 41.65)
    await db.insert(reports).values([
      { typeId, location: { x: -0.87976, y: 41.65 }, description: 'cerca cerca' },
      { typeId, location: { x: -0.8776, y: 41.65 }, description: 'lejos lejos' },
    ]);
    const near = await db
      .select({ d: reports.description })
      .from(reports)
      .where(sql`ST_DWithin(${geog(reports.location)}, ${pointGeog(-0.88, 41.65)}, 50)`);
    expect(near.map((r) => r.d)).toEqual(['cerca cerca']);
    const [row] = await db.select({ location: reports.location }).from(reports).limit(1);
    expect(row!.location.x).toBeCloseTo(-0.87976, 5);
  });
});
