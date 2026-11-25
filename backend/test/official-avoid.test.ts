import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '../src/db/client.js';
import { officialFeatures } from '../src/db/schema.js';
import {
  capZones,
  findOfficialWorkZones,
  sampleLine,
  WORK_RADIUS_M,
  type OfficialWorkZone,
} from '../src/modules/routing/official-avoid.js';
import { closeTestDb, getTestDb, resetDb } from './helpers/db.js';

let db: Db;
beforeAll(async () => {
  db = await getTestDb();
});
beforeEach(async () => resetDb(db));
afterAll(closeTestDb);

const M_LAT = 110540;
const north = (lat: number, m: number) => lat + m / M_LAT;
const from = { lon: -0.885, lat: 41.65 };
const to = { lon: -0.875, lat: 41.66 };
let seq = 0;
async function work(o: {
  lon?: number;
  lat?: number;
  tipo?: string;
  fin?: string | null;
  layer?: string;
  line?: [number, number][] | null;
}) {
  const [row] = await db
    .insert(officialFeatures)
    .values({
      layerSlug: o.layer ?? 'obras',
      sourceId: String(++seq),
      location: { x: o.lon ?? -0.88, y: o.lat ?? 41.655 },
      line: o.line ? { type: 'LineString', coordinates: o.line } : null,
      title: `Obra ${seq}`,
      properties: {
        tipo: o.tipo ?? 'Afecciones Importantes',
        fin: o.fin === undefined ? '2099-01-01' : o.fin,
      },
    })
    .returning();
  return row!;
}

describe('sampleLine', () => {
  it('una línea de 100 m da un punto cada 25 m incluidos los extremos', () => {
    const pts = sampleLine(
      [
        [-0.88, 41.65],
        [-0.88, north(41.65, 100)],
      ],
      25,
    );
    expect(pts).toHaveLength(5);
    expect(pts[0]).toEqual({ lon: -0.88, lat: 41.65 });
    expect(pts[4]!.lat).toBeCloseTo(north(41.65, 100), 6);
  });
});

describe('findOfficialWorkZones', () => {
  it('una obra sin tramo da un círculo en su punto', async () => {
    const w = await work({});
    const zones = await findOfficialWorkZones(db, from, to);
    expect(zones).toEqual([{ workId: w.id, lon: -0.88, lat: 41.655, radiusM: WORK_RADIUS_M }]);
  });

  it('una obra con tramo de 100 m da un círculo cada 25 m incluidos los extremos', async () => {
    await work({
      line: [
        [-0.88, 41.655],
        [-0.88, north(41.655, 100)],
      ],
    });
    expect(await findOfficialWorkZones(db, from, to)).toHaveLength(5);
  });

  it('ignora obras terminadas, de otras capas y los cortes de agua aunque cambien mayúsculas o acentos', async () => {
    await work({ fin: '2020-01-01' });
    await work({ layer: 'aseos' });
    for (const tipo of ['CORTES DE AGUA', 'Cortes de Agua', 'cortes de agua', 'Córtes de Água'])
      await work({ tipo });
    expect(await findOfficialWorkZones(db, from, to)).toEqual([]);
  });

  it('una obra sin fecha de fin sí cuenta', async () => {
    await work({ fin: null });
    expect(await findOfficialWorkZones(db, from, to)).toHaveLength(1);
  });

  it('solo cuenta obras dentro del recuadro del trayecto con 1 km de margen', async () => {
    await work({ lon: -0.88, lat: 41.67 }); // ~1,1 km al norte del destino: fuera
    await work({ lon: -0.88, lat: 41.665 }); // ~550 m: dentro
    expect(await findOfficialWorkZones(db, from, to)).toHaveLength(1);
  });

  it('una calle cortada larga cuyo punto cae fuera del margen pero cuyo tramo cruza el trayecto sí cuenta', async () => {
    // Punto de la obra a ~2,5 km al oeste; su tramo llega hasta el centro del trayecto.
    await work({
      lon: -0.915,
      lat: 41.655,
      line: [
        [-0.915, 41.655],
        [-0.88, 41.655],
      ],
    });
    const zones = await findOfficialWorkZones(db, from, to);
    expect(zones.some((z) => z.lon > -0.886 && z.lon < -0.874)).toBe(true);
  });

  it('quita solo los círculos que contienen el origen o el destino', async () => {
    // Calle cortada de 100 m que empieza justo en el origen: el primer círculo se quita, el resto se esquiva.
    await work({
      line: [
        [from.lon, from.lat],
        [from.lon, north(from.lat, 100)],
      ],
    });
    const zones = await findOfficialWorkZones(db, from, to);
    expect(zones.length).toBeGreaterThanOrEqual(3);
    expect(zones.length).toBeLessThan(5);
    for (const z of zones)
      expect(Math.abs(z.lat - from.lat) * M_LAT).toBeGreaterThan(WORK_RADIUS_M);
  });
});

describe('capZones', () => {
  it('capZones conserva siempre los avisos de usuarios y recorta los oficiales más lejanos a la recta', () => {
    const user = Array.from({ length: 10 }, (_, i) => ({
      id: `u${i}`,
      lon: -0.88,
      lat: 41.655,
      radiusM: 25,
    }));
    // 200 oficiales: los i pequeños están sobre la recta; los grandes, cada vez más lejos.
    const official: OfficialWorkZone[] = Array.from({ length: 200 }, (_, i) => ({
      workId: i,
      lon: -0.88 + i * 0.0001,
      lat: 41.655 - i * 0.0001,
      radiusM: 25,
    }));
    const kept = capZones(user, official, from, to, 150);
    expect(kept).toHaveLength(140);
    const ids = kept.map((z) => z.workId).sort((a, b) => a - b);
    expect(ids[0]).toBe(0);
    expect(ids.at(-1)).toBe(139);
  });

  it('si hay menos que el límite no recorta nada', () => {
    const official: OfficialWorkZone[] = [{ workId: 1, lon: -0.88, lat: 41.655, radiusM: 25 }];
    expect(capZones([], official, from, to)).toEqual(official);
  });
});
