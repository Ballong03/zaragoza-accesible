import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '../src/db/client.js';
import { officialFeatures, officialLayers } from '../src/db/schema.js';
import {
  SourceError,
  type NormalizedFeature,
  type Source,
} from '../src/modules/official/sources.js';
import { syncAll, syncLayer } from '../src/modules/official/sync.js';
import { closeTestDb, getTestDb, resetDb } from './helpers/db.js';

let db: Db;
beforeAll(async () => {
  db = await getTestDb();
});
beforeEach(async () => resetDb(db));
afterAll(closeTestDb);

const feature = (i: number, o: Partial<NormalizedFeature> = {}): NormalizedFeature => ({
  sourceId: String(i),
  lon: -0.88 + i / 10_000,
  lat: 41.65,
  title: `Aseo ${i}`,
  address: `Calle ${i}`,
  properties: { horario: '9 a 21' },
  line: null,
  sourceUpdatedAt: `2026-11-${String(10 + (i % 10)).padStart(2, '0')}T10:00:00`,
  ...o,
});
const fake = (out: NormalizedFeature[] | Error, slug: Source['slug'] = 'aseos'): Source => ({
  slug,
  name: 'x',
  url: 'https://x.test',
  async fetchAll() {
    if (out instanceof Error) throw out;
    return out;
  },
});
const layer = async (slug = 'aseos') =>
  (await db.query.officialLayers.findFirst({ where: eq(officialLayers.slug, slug) }))!;
const titles = async (slug = 'aseos') =>
  (
    await db
      .select({ t: officialFeatures.title })
      .from(officialFeatures)
      .where(eq(officialFeatures.layerSlug, slug))
  )
    .map((r) => r.t)
    .sort();

describe('syncLayer', () => {
  it('una sincronización buena sustituye los elementos y fija synced_at', async () => {
    await syncLayer(db, fake([feature(1), feature(2)]));
    const r = await syncLayer(db, fake([feature(2), feature(3), feature(4)]));
    expect(r).toEqual({ slug: 'aseos', ok: true, count: 3, discarded: 0 });
    expect(await titles()).toEqual(['Aseo 2', 'Aseo 3', 'Aseo 4']);
    const l = await layer();
    expect(l.syncedAt).not.toBeNull();
    expect(l.sourceUpdatedAt?.toISOString()).toBe(new Date('2026-11-14T10:00:00').toISOString());
    expect(l.lastError).toBeNull();
  });

  it('0 elementos válidos → conserva los anteriores y guarda last_error', async () => {
    await syncLayer(db, fake([feature(1), feature(2)]));
    const before = (await layer()).syncedAt;
    const r = await syncLayer(db, fake([]));
    expect(r.ok).toBe(false);
    expect(r.error).toBe('La fuente no devolvió ningún elemento válido.');
    expect(await titles()).toEqual(['Aseo 1', 'Aseo 2']);
    const l = await layer();
    expect(l.lastError).toBe('La fuente no devolvió ningún elemento válido.');
    expect(l.lastErrorAt).not.toBeNull();
    expect(l.syncedAt).toEqual(before);
  });

  it('menos del 50 % de la copia anterior → conserva y explica', async () => {
    await syncLayer(db, fake([1, 2, 3, 4, 5].map((i) => feature(i))));
    const r = await syncLayer(db, fake([feature(1), feature(2)]));
    expect(r.ok).toBe(false);
    expect(r.error).toBe(
      'La fuente devolvió 2 elementos y la copia anterior tenía 5; se conserva la anterior.',
    );
    expect(await titles()).toHaveLength(5);
  });

  it('justo la mitad se acepta', async () => {
    await syncLayer(db, fake([1, 2, 3, 4].map((i) => feature(i))));
    expect((await syncLayer(db, fake([feature(1), feature(2)]))).ok).toBe(true);
  });

  it('SourceError → conserva y guarda el mensaje', async () => {
    await syncLayer(db, fake([feature(1)]));
    const r = await syncLayer(db, fake(new SourceError('La fuente no respondió (HTTP 500).')));
    expect(r).toMatchObject({ ok: false, error: 'La fuente no respondió (HTTP 500).' });
    expect(await titles()).toEqual(['Aseo 1']);
    expect((await layer()).lastError).toBe('La fuente no respondió (HTTP 500).');
  });

  it('una sincronización buena tras un error limpia last_error', async () => {
    await syncLayer(db, fake(new SourceError('fallo')));
    expect((await layer()).lastError).toBe('fallo');
    await syncLayer(db, fake([feature(1)]));
    const l = await layer();
    expect(l.lastError).toBeNull();
    expect(l.lastErrorAt).toBeNull();
  });

  it('ids repetidos en la fuente no rompen la sincronización (se queda el primero)', async () => {
    const r = await syncLayer(
      db,
      fake([feature(1), feature(1, { title: 'Duplicado' }), feature(2)]),
    );
    expect(r).toMatchObject({ ok: true, count: 2, discarded: 1 });
    expect(await titles()).toEqual(['Aseo 1', 'Aseo 2']);
  });
});

describe('syncLayer · robustez', () => {
  it('la regla del 50 % compara con las obras aún vigentes, no con las ya terminadas', async () => {
    const obra = (i: number, fin: string) => feature(i, { properties: { tipo: 'Obras', fin } });
    // 10 guardadas, de las que 7 ya han terminado: solo 3 siguen vigentes.
    await syncLayer(
      db,
      fake(
        [1, 2, 3]
          .map((i) => obra(i, '2099-01-01'))
          .concat([4, 5, 6, 7, 8, 9, 10].map((i) => obra(i, '2099-01-01'))),
        'obras',
      ),
    );
    await db.execute(
      sql`UPDATE official_features SET properties = jsonb_set(properties, '{fin}', '"2020-01-01"') WHERE layer_slug = 'obras' AND source_id::int > 3`,
    );
    const r = await syncLayer(
      db,
      fake(
        [1, 2, 3].map((i) => obra(i, '2099-01-01')),
        'obras',
      ),
    );
    expect(r.ok).toBe(true);
    expect(await titles('obras')).toEqual(['Aseo 1', 'Aseo 2', 'Aseo 3']);
  });

  it('una fecha de actualización ilegible no rompe la sincronización', async () => {
    const r = await syncLayer(db, fake([feature(1, { sourceUpdatedAt: 'ayer por la tarde' })]));
    expect(r.ok).toBe(true);
    expect((await layer()).sourceUpdatedAt).toBeNull();
  });

  it('si falla el guardado en la base de datos, se apunta el error y syncAll sigue con las demás capas', async () => {
    // Postgres rechaza el carácter nulo en un texto: el guardado falla.
    const broken = feature(1, { title: 'a\u0000b' });
    const results = await syncAll(db, undefined, {
      obras: fake([broken], 'obras'),
      'aparcamiento-pmr': fake([feature(10)], 'aparcamiento-pmr'),
      aseos: fake([feature(20)], 'aseos'),
    });
    expect(results.map((x) => [x.slug, x.ok])).toEqual([
      ['obras', false],
      ['aparcamiento-pmr', true],
      ['aseos', true],
    ]);
    expect(results[0]!.error).toMatch(/^No se pudieron guardar los datos/);
    expect((await layer('obras')).lastError).toMatch(/^No se pudieron guardar los datos/);
  });
});

describe('syncAll', () => {
  it('syncAll sigue con las demás capas si una falla', async () => {
    const results = await syncAll(db, undefined, {
      obras: fake(new SourceError('caída'), 'obras'),
      'aparcamiento-pmr': fake([feature(10)], 'aparcamiento-pmr'),
      aseos: fake([feature(20)], 'aseos'),
    });
    expect(results.map((r) => [r.slug, r.ok])).toEqual([
      ['obras', false],
      ['aparcamiento-pmr', true],
      ['aseos', true],
    ]);
  });
});
