import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '../src/db/client.js';
import { buildAvoidPolygons, circlePolygon } from '../src/modules/routing/avoid.js';
import { closeTestDb, getTestDb, resetDb } from './helpers/db.js';
import { insertReport } from './helpers/reports.js';

let db: Db;
beforeAll(async () => {
  db = await getTestDb();
});
beforeEach(() => resetDb(db));
afterAll(closeTestDb);

const espana = { lon: -0.8834, lat: 41.6517 };
const aragon = { lon: -0.8835, lat: 41.6468 };
const metres = (a: [number, number], b: [number, number]) =>
  Math.hypot((a[0] - b[0]) * 111320 * Math.cos((b[1] * Math.PI) / 180), (a[1] - b[1]) * 110540);

describe('circlePolygon', () => {
  it('devuelve 17 puntos (anillo cerrado) a ~radiusM del centro', () => {
    const ring = circlePolygon({ lon: -0.8838, lat: 41.6495 }, 25);
    expect(ring).toHaveLength(17);
    expect(ring[0]).toEqual(ring[16]);
    for (const p of ring) expect(metres(p, [-0.8838, 41.6495])).toBeCloseTo(25, 0);
  });
});

describe('buildAvoidPolygons', () => {
  it('incluye solo aceptados de tipos que bloquean, dentro del rectángulo ampliado', async () => {
    await insertReport(db, { lon: -0.8838, lat: 41.6495, type: 'obras', status: 'aceptado' });
    await insertReport(db, { lon: -0.8836, lat: 41.649, type: 'obras', status: 'pendiente' });
    await insertReport(db, {
      lon: -0.8837,
      lat: 41.6485,
      type: 'semaforo-sonoro',
      status: 'aceptado',
    });
    await insertReport(db, { lon: -0.99, lat: 41.71, type: 'obras', status: 'aceptado' }); // Utebo, ~10 km
    const avoid = await buildAvoidPolygons(db, espana, aragon);
    expect(avoid?.type).toBe('MultiPolygon');
    expect(avoid?.coordinates).toHaveLength(1);
    const ring = avoid!.coordinates[0]![0]!;
    expect(metres(ring[0]!, [-0.8838, 41.6495])).toBeCloseTo(25, 0);
  });

  it('excluye el círculo que contiene el origen o el destino', async () => {
    await insertReport(db, { lon: espana.lon + 0.00005, lat: espana.lat, type: 'obras' }); // ~4 m del origen
    await insertReport(db, {
      lon: aragon.lon,
      lat: aragon.lat + 0.00005,
      type: 'ascensor-averiado',
    }); // ~6 m del destino
    expect(await buildAvoidPolygons(db, espana, aragon)).toBeNull();
  });

  it('sin avisos devuelve null', async () => {
    expect(await buildAvoidPolygons(db, espana, aragon)).toBeNull();
  });
});
