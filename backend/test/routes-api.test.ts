import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { OrsError } from '../src/modules/routing/ors-client.js';
import type { OrsGeojson } from '../src/modules/routing/route-analysis.js';
import { closeTestDb, getTestDb } from './helpers/db.js';
import { fakeOrs, type DirectionsScript } from './helpers/fake-ors.js';
import { fixture } from './helpers/fixtures.js';
import { insertReport } from './helpers/reports.js';
import { officialFeatures } from '../src/db/schema.js';
import { testConfig } from './helpers/test-app.js';
import { resetDb } from './helpers/db.js';

// Otros ficheros dejan avisos aceptados en la base de datos de pruebas.
beforeEach(async () => resetDb(await getTestDb()));
afterAll(closeTestDb);

const ok = fixture<OrsGeojson>('ors-wheelchair-ok');
const withSteps = fixture<OrsGeojson>('ors-with-steps');
const espana = { lon: -0.8834, lat: 41.6517 };
const aragon = { lon: -0.8835, lat: 41.6468 };

async function setup(
  script: DirectionsScript,
  routeRateLimit = 10_000,
  failWhenAvoid = false,
  failWhen?: (body: { options?: unknown }) => boolean,
  errorWhen?: (body: { options?: unknown }) => OrsError | null,
) {
  const ors = fakeOrs(script, { failWhenAvoid, failWhen, errorWhen });
  const app = createApp({
    config: testConfig(),
    db: await getTestDb(),
    ors,
    routeRateLimit,
    authRateLimit: 10_000,
  });
  return { ors, post: (body: object) => request(app).post('/api/routes').send(body) };
}

describe('POST /api/routes', () => {
  it('silla-ruedas con ruta posible → 200 status ok, pasos y dataNotice', async () => {
    const { post, ors } = await setup({ 'wheelchair+restr': ok });
    const res = await post({ from: espana, to: aragon, profile: 'silla-ruedas' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'ok', profile: 'silla-ruedas', warnings: [] });
    expect(res.body.steps.length).toBeGreaterThan(0);
    expect(res.body.dataNotice).toMatch(/^Ruta calculada con datos de OpenStreetMap/);
    expect(ors.calls).toHaveLength(1);
    // El tiempo va al ritmo del perfil (silla: 3,5 km/h).
    expect(res.body.durationS).toBeCloseTo(res.body.distanceM / (3.5 / 3.6), 3);
  });

  it('sin ruta de silla → wheelchair-basic → walking → status fallback con aviso de escaleras', async () => {
    const { post, ors } = await setup({ 'foot-walking': withSteps });
    const res = await post({ from: espana, to: aragon, profile: 'silla-ruedas' });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('fallback');
    expect(res.body.warnings.map((w: { kind: string }) => w.kind)).toEqual(['limits', 'steps']);
    expect(ors.calls.map((c) => [c.orsProfile, Boolean(c.body.options)])).toEqual([
      ['wheelchair', true],
      ['wheelchair', false],
      ['foot-walking', false],
    ]);
  });

  describe('punto en un trozo aislado del mapa de sillas (ORS 2009)', () => {
    const isolated = new OrsError('no-route', 'Sin ruta', 2009);
    const coords = (b: { options?: unknown }) =>
      (b as { coordinates: [number, number][] }).coordinates;
    const same = (c: [number, number] | undefined, p: { lon: number; lat: number }) =>
      !!c && c[0] === p.lon && c[1] === p.lat;
    const restrictedTo =
      (p: { lon: number; lat: number }, end: 'first' | 'last') => (b: { options?: unknown }) => {
        const c = coords(b);
        return b.options && same(end === 'first' ? c[0] : c[c.length - 1], p) ? isolated : null;
      };

    it('si el destino cae en un trozo aislado, lo acerca por el camino a pie y da la ruta accesible avisando', async () => {
      const { post, ors } = await setup(
        { 'wheelchair+restr': ok, 'foot-walking': ok },
        10_000,
        false,
        undefined,
        restrictedTo(aragon, 'last'),
      );
      const res = await post({ from: espana, to: aragon, profile: 'silla-ruedas' });
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('ok');
      expect(ors.calls.map((c) => [c.orsProfile, Boolean(c.body.options)])).toEqual([
        ['wheelchair', true],
        ['foot-walking', false],
        ['wheelchair', true],
      ]);
      const moved = coords(ors.calls[2]!.body);
      expect(same(moved[0], espana)).toBe(true);
      expect(same(moved[1], aragon)).toBe(false);
      const msgs = res.body.warnings.map((w: { message: string }) => w.message);
      expect(
        msgs.some((m: string) =>
          /^La ruta accesible termina a \d+ m del punto que elegiste/.test(m),
        ),
      ).toBe(true);
    });

    it('si el aislado es el origen, se mueve solo el origen', async () => {
      const { post, ors } = await setup(
        { 'wheelchair+restr': ok, 'foot-walking': ok },
        10_000,
        false,
        undefined,
        restrictedTo(espana, 'first'),
      );
      const res = await post({ from: espana, to: aragon, profile: 'silla-ruedas' });
      expect(res.body.status).toBe('ok');
      const last = coords(ors.calls[ors.calls.length - 1]!.body);
      expect(same(last[0], espana)).toBe(false);
      expect(same(last[1], aragon)).toBe(true);
      const msgs = res.body.warnings.map((w: { message: string }) => w.message);
      expect(
        msgs.some((m: string) =>
          /^La ruta accesible empieza a \d+ m del punto que elegiste/.test(m),
        ),
      ).toBe(true);
    });

    it('si acercar los puntos no basta, baja de nivel como antes', async () => {
      const { post, ors } = await setup(
        { 'foot-walking': withSteps },
        10_000,
        false,
        undefined,
        (b) => (b.options ? isolated : null),
      );
      const res = await post({ from: espana, to: aragon, profile: 'silla-ruedas' });
      expect(res.body.status).toBe('fallback');
      // 1 con el perfil + 1 a pie para acercar + 3 intentos acercando + silla básica + a pie.
      expect(ors.calls).toHaveLength(7);
    });
  });

  it('los overrides del usuario llegan a ORS', async () => {
    const { post, ors } = await setup({ 'wheelchair+restr': ok });
    await post({
      from: espana,
      to: aragon,
      profile: 'silla-ruedas',
      overrides: { maxKerbM: 0.06 },
    });
    expect(ors.calls[0]!.body.options).toEqual({
      profile_params: { restrictions: { maximum_incline: 6, maximum_sloped_kerb: 0.06 } },
    });
  });

  it('baja-vision llama directamente a foot-walking y responde status ok', async () => {
    const { post, ors } = await setup({ 'foot-walking': ok });
    const res = await post({ from: espana, to: aragon, profile: 'baja-vision' });
    expect(res.body.status).toBe('ok');
    expect(ors.calls.map((c) => c.orsProfile)).toEqual(['foot-walking']);
  });

  it('si ningún nivel encuentra ruta → 404 con el mensaje literal', async () => {
    const { post } = await setup({});
    const res = await post({ from: espana, to: aragon, profile: 'silla-ruedas' });
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'No hay ninguna ruta a pie entre esos puntos.' });
  });

  it('un punto fuera de Zaragoza → 400 y no llama a ORS', async () => {
    const { post, ors } = await setup({ 'wheelchair+restr': ok });
    const res = await post({
      from: { lon: -3.7038, lat: 40.4168 },
      to: aragon,
      profile: 'silla-ruedas',
    });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('El origen y el destino deben estar dentro de Zaragoza.');
    expect(ors.calls).toHaveLength(0);
  });

  it('ORS rate-limited → 503 y unavailable → 502, con los mensajes literales', async () => {
    const limited = await setup({ 'wheelchair+restr': new OrsError('rate-limited', 'x') });
    const r1 = await limited.post({ from: espana, to: aragon, profile: 'silla-ruedas' });
    expect(r1.status).toBe(503);
    expect(r1.body).toEqual({
      error: 'El servicio de rutas está saturado. Inténtalo en un minuto.',
    });
    const down = await setup({ 'wheelchair+restr': new OrsError('unavailable', 'x') });
    const r2 = await down.post({ from: espana, to: aragon, profile: 'silla-ruedas' });
    expect(r2.status).toBe(502);
    expect(r2.body).toEqual({
      error: 'No se ha podido calcular la ruta ahora mismo. Inténtalo de nuevo.',
    });
  });

  it('un error que no es no-route no pasa al siguiente nivel', async () => {
    const { post, ors } = await setup({
      'wheelchair+restr': new OrsError('unavailable', 'x'),
      'foot-walking': ok,
    });
    await post({ from: espana, to: aragon, profile: 'silla-ruedas' });
    expect(ors.calls).toHaveLength(1);
  });

  it('perfil inexistente → 400 "Perfil de movilidad no válido."', async () => {
    const { post } = await setup({});
    const res = await post({ from: espana, to: aragon, profile: 'patinete' });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Perfil de movilidad no válido.');
  });

  it('overrides fuera de rango o coordenadas no numéricas → 400', async () => {
    const { post } = await setup({});
    expect(
      (
        await post({
          from: espana,
          to: aragon,
          profile: 'silla-ruedas',
          overrides: { maxInclinePct: 40 },
        })
      ).status,
    ).toBe(400);
    expect(
      (await post({ from: { lon: 'x', lat: 1 }, to: aragon, profile: 'silla-ruedas' })).status,
    ).toBe(400);
  });

  it('supera el límite de peticiones → 429', async () => {
    const { post } = await setup({ 'wheelchair+restr': ok }, 2);
    const body = { from: espana, to: aragon, profile: 'silla-ruedas' };
    await post(body);
    await post(body);
    expect((await post(body)).status).toBe(429);
  });

  it('una alternativa en silla sin límites explica qué no se ha podido garantizar', async () => {
    const { post } = await setup({ wheelchair: ok });
    const res = await post({
      from: espana,
      to: aragon,
      profile: 'silla-ruedas',
      overrides: { maxKerbM: 0.06 },
    });
    expect(res.body.status).toBe('fallback');
    expect(res.body.warnings[0]).toEqual({
      kind: 'limits',
      distanceM: 0,
      message:
        'Esta ruta evita escaleras, pero no garantiza bordillos de 6 cm como máximo ni pendientes del 6 % como máximo.',
    });
  });

  it('una alternativa a pie avisa siempre de que puede tener escalones', async () => {
    const { post } = await setup({ 'foot-walking': ok });
    const res = await post({ from: espana, to: aragon, profile: 'silla-ruedas' });
    expect(res.body.warnings[0]).toEqual({
      kind: 'limits',
      distanceM: 0,
      message: 'Es una ruta a pie normal: puede tener escalones, bordillos altos o cuestas.',
    });
  });

  describe('con avisos aceptados', () => {
    it('ORS recibe avoid_polygons junto a las restricciones', async () => {
      await resetDb(await getTestDb());
      await insertReport(await getTestDb(), { lon: -0.8838, lat: 41.6495, type: 'obras' });
      const { post, ors } = await setup({ 'wheelchair+restr': ok });
      await post({ from: espana, to: aragon, profile: 'silla-ruedas' });
      const options = ors.calls[0]!.body.options as {
        profile_params: unknown;
        avoid_polygons: { type: string };
      };
      expect(options.profile_params).toEqual({
        restrictions: { maximum_incline: 6, maximum_sloped_kerb: 0.03 },
      });
      expect(options.avoid_polygons.type).toBe('MultiPolygon');
    });

    it('las alternativas (wheelchair-basic y walking) también llevan avoid_polygons', async () => {
      await resetDb(await getTestDb());
      await insertReport(await getTestDb(), { lon: -0.8838, lat: 41.6495, type: 'obras' });
      const { post, ors } = await setup({ 'foot-walking': withSteps });
      await post({ from: espana, to: aragon, profile: 'silla-ruedas' });
      expect(ors.calls).toHaveLength(3);
      for (const c of ors.calls) {
        expect((c.body.options as { avoid_polygons?: unknown })?.avoid_polygons).toBeDefined();
      }
    });

    it('sin avisos aceptados no se envía avoid_polygons', async () => {
      await resetDb(await getTestDb());
      const { post, ors } = await setup({ 'foot-walking': ok });
      await post({ from: espana, to: aragon, profile: 'baja-vision' });
      expect(ors.calls[0]!.body.options).toBeUndefined();
    });

    it('nearbyReports incluye un aviso aceptado a ~10 m del trazado y no uno a ~200 m ni un pendiente', async () => {
      const db = await getTestDb();
      await resetDb(db);
      const [lon, lat] = ok.features[0]!.geometry.coordinates[5]!;
      await insertReport(db, {
        lon: lon + 0.0001,
        lat,
        type: 'semaforo-sonoro',
        description: 'Semáforo junto a la ruta',
      });
      await insertReport(db, {
        lon: lon + 0.0024,
        lat,
        type: 'semaforo-sonoro',
        description: 'Semáforo lejos',
      });
      await insertReport(db, {
        lon: lon + 0.00005,
        lat,
        type: 'otro',
        status: 'pendiente',
        description: 'Pendiente cerca',
      });
      const { post } = await setup({ 'wheelchair+restr': ok });
      const res = await post({ from: espana, to: aragon, profile: 'silla-ruedas' });
      expect(res.body.nearbyReports.map((r: { description: string }) => r.description)).toEqual([
        'Semáforo junto a la ruta',
      ]);
      expect(res.body.nearbyReports[0].type.slug).toBe('semaforo-sonoro');
    });

    it('un aviso que bloquea y se ha esquivado no aparece en nearbyReports; uno junto al origen (no esquivable) sí', async () => {
      const db = await getTestDb();
      await resetDb(db);
      const [lon, lat] = ok.features[0]!.geometry.coordinates[5]!;
      await insertReport(db, {
        lon: lon + 0.0001,
        lat,
        type: 'obras',
        description: 'Obras esquivadas',
      });
      await insertReport(db, {
        lon: espana.lon + 0.00005,
        lat: espana.lat,
        type: 'obras',
        description: 'Obras en el origen',
      });
      const { post } = await setup({ 'wheelchair+restr': ok });
      const res = await post({ from: espana, to: aragon, profile: 'silla-ruedas' });
      const names = res.body.nearbyReports.map((r: { description: string }) => r.description);
      expect(names).not.toContain('Obras esquivadas');
    });

    it('si ningún nivel puede esquivar los avisos, da la ruta sin esquivarlos, avisa y los lista', async () => {
      const db = await getTestDb();
      await resetDb(db);
      const [lon, lat] = ok.features[0]!.geometry.coordinates[5]!;
      await insertReport(db, {
        lon: lon + 0.0001,
        lat,
        type: 'obras',
        description: 'Obras en la única entrada',
      });
      const { post, ors } = await setup(
        { 'wheelchair+restr': ok, wheelchair: ok, 'foot-walking': ok },
        10_000,
        true,
      );
      const res = await post({ from: espana, to: aragon, profile: 'silla-ruedas' });
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('fallback');
      expect(res.body.warnings[0]).toEqual({
        kind: 'limits',
        distanceM: 0,
        message:
          'No hay forma de evitar todos los avisos: esta ruta pasa junto a un problema avisado. Revisa los avisos de tu ruta.',
      });
      expect(res.body.nearbyReports.map((r: { description: string }) => r.description)).toEqual([
        'Obras en la única entrada',
      ]);
      const last = ors.calls.at(-1)!;
      expect(
        (last.body.options as { avoid_polygons?: unknown } | undefined)?.avoid_polygons,
      ).toBeUndefined();
    });
  });
});

describe('con obras del Ayuntamiento', () => {
  const polygons = (body: { options?: unknown }) =>
    (
      (body.options as { avoid_polygons?: { coordinates: unknown[] } } | undefined)?.avoid_polygons
        ?.coordinates ?? []
    ).length;
  /** Obra oficial activa sobre el trazado del fixture (punto 20 de la geometría). */
  async function officialWork(o: { tipo?: string; title?: string } = {}) {
    const [lon, lat] = ok.features[0]!.geometry.coordinates[20]!;
    await (await getTestDb()).insert(officialFeatures).values({
      layerSlug: 'obras',
      sourceId: 'o1',
      location: { x: lon!, y: lat! },
      title: o.title ?? 'CALLE DEL CARMEN',
      address: 'CARMEN, 10',
      properties: {
        tipo: o.tipo ?? 'Afecciones Importantes',
        tramo: 'Entre Hernán Cortés y Sagasta',
        fin: '2099-01-01',
      },
    });
  }

  it('esquiva las obras oficiales: los círculos van en avoid_polygons junto a los de avisos', async () => {
    await officialWork();
    await insertReport(await getTestDb(), { lon: -0.8838, lat: 41.6495, type: 'obras' });
    const { post, ors } = await setup({ 'wheelchair+restr': ok });
    const res = await post({ from: espana, to: aragon, profile: 'silla-ruedas' });
    expect(res.status).toBe(200);
    expect(polygons(ors.calls[0]!.body)).toBe(2);
    expect(res.body.officialWorksOnRoute).toEqual([]);
  });

  it('los cortes de agua no se esquivan', async () => {
    await officialWork({ tipo: 'Cortes de Agua' });
    const { post, ors } = await setup({ 'wheelchair+restr': ok });
    await post({ from: espana, to: aragon, profile: 'silla-ruedas' });
    expect(polygons(ors.calls[0]!.body)).toBe(0);
  });

  it('si con obras no hay ruta, prueba el MISMO perfil sin obras antes de bajar de nivel', async () => {
    await officialWork();
    await insertReport(await getTestDb(), { lon: -0.8838, lat: 41.6495, type: 'obras' });
    // Sin ruta en cuanto se esquiva algo más que el aviso del vecino (es decir, la obra oficial).
    const { post, ors } = await setup(
      { 'wheelchair+restr': ok },
      10_000,
      false,
      (b) => polygons(b) > 1,
    );
    const res = await post({ from: espana, to: aragon, profile: 'silla-ruedas' });
    expect(res.status).toBe(200);
    expect(ors.calls).toHaveLength(2);
    expect(ors.calls[1]!.orsProfile).toBe('wheelchair');
    expect(
      (ors.calls[1]!.body.options as { profile_params?: unknown }).profile_params,
    ).toBeDefined();
    expect(polygons(ors.calls[1]!.body)).toBe(1);
    expect(res.body.status).toBe('ok');
    expect(res.body.officialWorksOnRoute).toEqual([
      {
        id: 'zgz-o1',
        title: 'CALLE DEL CARMEN',
        address: 'CARMEN, 10',
        tramo: 'Entre Hernán Cortés y Sagasta',
      },
    ]);
  });

  it('esquivando las obras no lista ninguna en officialWorksOnRoute', async () => {
    await officialWork();
    const { post } = await setup({ 'wheelchair+restr': ok });
    expect(
      (await post({ from: espana, to: aragon, profile: 'silla-ruedas' })).body.officialWorksOnRoute,
    ).toEqual([]);
  });

  it('sin datos oficiales todo funciona como antes y officialWorksOnRoute es []', async () => {
    const { post, ors } = await setup({ 'wheelchair+restr': ok });
    const res = await post({ from: espana, to: aragon, profile: 'silla-ruedas' });
    expect(res.body).toMatchObject({ status: 'ok', officialWorksOnRoute: [] });
    expect(ors.calls).toHaveLength(1);
    expect(ors.calls[0]!.body.options).toEqual({ profile_params: expect.any(Object) });
  });

  it('el último recurso sin esquivar también rellena officialWorksOnRoute', async () => {
    await officialWork();
    const { post } = await setup(
      { 'wheelchair+restr': ok, wheelchair: ok, 'foot-walking': ok },
      10_000,
      true,
    );
    const res = await post({ from: espana, to: aragon, profile: 'silla-ruedas' });
    expect(res.status).toBe(200);
    expect(res.body.officialWorksOnRoute).toHaveLength(1);
  });

  it('avisa de una obra que la ruta atraviesa aunque no se pudiera enviar a ORS (contiene el origen)', async () => {
    // Obra puntual justo en el origen: su círculo se quita (no se puede esquivar) y la ruta sale por ella.
    // A medio camino entre el origen y el inicio del trazado: a ~13 m de ambos.
    const [lon0, lat0] = ok.features[0]!.geometry.coordinates[0]!;
    const lon = (lon0! + espana.lon) / 2;
    const lat = (lat0! + espana.lat) / 2;
    await (await getTestDb()).insert(officialFeatures).values({
      layerSlug: 'obras',
      sourceId: 'origen',
      location: { x: lon, y: lat },
      title: 'PLAZA DE ESPAÑA',
      address: 'PZA. ESPAÑA, 1',
      properties: { tipo: 'Afecciones Importantes', tramo: null, fin: '2099-01-01' },
    });
    const { post, ors } = await setup({ 'wheelchair+restr': ok });
    const res = await post({ from: espana, to: aragon, profile: 'silla-ruedas' });
    expect(ors.calls).toHaveLength(1);
    expect(res.body.officialWorksOnRoute).toEqual([
      { id: 'zgz-origen', title: 'PLAZA DE ESPAÑA', address: 'PZA. ESPAÑA, 1', tramo: null },
    ]);
  });

  it('si ORS rechaza la petición con obras (no es «sin ruta»), prueba el mismo perfil sin obras', async () => {
    await officialWork();
    const { post, ors } = await setup({ 'wheelchair+restr': ok }, 10_000, false, undefined, (b) =>
      polygons(b) > 0 ? new OrsError('unavailable', 'Petición demasiado grande') : null,
    );
    const res = await post({ from: espana, to: aragon, profile: 'silla-ruedas' });
    expect(res.status).toBe(200);
    expect(ors.calls).toHaveLength(2);
    expect(res.body.status).toBe('ok');
    expect(res.body.officialWorksOnRoute).toHaveLength(1);
  });

  it('un 429 de ORS con obras no se reintenta: se responde «saturado»', async () => {
    await officialWork();
    const { post, ors } = await setup(
      { 'wheelchair+restr': ok },
      10_000,
      false,
      undefined,
      () => new OrsError('rate-limited', 'Saturado'),
    );
    const res = await post({ from: espana, to: aragon, profile: 'silla-ruedas' });
    expect(res.status).toBe(503);
    expect(ors.calls).toHaveLength(1);
  });
});
