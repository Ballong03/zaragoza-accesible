import { eq } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { mobilityProfiles, officialFeatures, userMobility } from '../src/db/schema.js';
import type { ExplainInput, ParsedRequest, ParseInput } from '../src/modules/ai/ai-provider.js';
import type { OrsGeojson } from '../src/modules/routing/route-analysis.js';
import { closeTestDb, getTestDb, resetDb } from './helpers/db.js';
import { fakeAi, unavailable, type FakeAi } from './helpers/fake-ai.js';
import { fakeOrs, type FakeOrs } from './helpers/fake-ors.js';
import { fixture } from './helpers/fixtures.js';
import { testConfig } from './helpers/test-app.js';
import { newUser } from './helpers/users.js';

beforeEach(async () => resetDb(await getTestDb()));
afterAll(closeTestDb);

const ok = fixture<OrsGeojson>('ors-wheelchair-ok');
const pilar = { label: 'Plaza del Pilar, Zaragoza', lon: -0.8773, lat: 41.6561 };
const aljaferia = { label: 'Palacio de la Aljafería, Zaragoza', lon: -0.8967, lat: 41.6566 };
const route = (o: Partial<Extract<ParsedRequest, { kind: 'route' }>> = {}): ParsedRequest => ({
  kind: 'route',
  origin: 'el Pilar',
  destination: 'la Aljafería',
  profile: 'silla-ruedas',
  preferences: [],
  ...o,
});

async function setup(
  ai: FakeAi,
  prepare: (ors: FakeOrs) => void = () => undefined,
  assistantRateLimit = 10_000,
) {
  const ors = fakeOrs({ 'wheelchair+restr': ok, wheelchair: ok, 'foot-walking': ok });
  ors.placesByText = { 'el Pilar': [pilar], 'la Aljafería': [aljaferia] };
  prepare(ors);
  const app = createApp({
    config: testConfig(),
    db: await getTestDb(),
    ors,
    ai,
    authRateLimit: 10_000,
    assistantRateLimit,
  });
  return {
    app,
    ors,
    ask: (body: object, token?: string) => {
      const r = request(app).post('/api/assistant');
      if (token) r.set('Authorization', `Bearer ${token}`);
      return r.send(body);
    },
  };
}

describe('POST /api/assistant', () => {
  it('interpreta, geocodifica, calcula y explica', async () => {
    const ai = fakeAi({ parsed: route(), explanation: 'Sal del Pilar hacia el oeste…' });
    const { ask } = await setup(ai);
    const res = await ask({ message: 'Del Pilar a la Aljafería en silla' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      kind: 'route',
      from: pilar,
      to: aljaferia,
      profile: 'silla-ruedas',
      explanation: 'Sal del Pilar hacia el oeste…',
    });
    expect(res.body.route.status).toBe('ok');
    const explain = ai.calls.find((c) => c.op === 'explainRoute')!.input as ExplainInput;
    expect(explain.profileName).toBe('Silla de ruedas');
    expect(explain.steps.length).toBeGreaterThan(0);
    const parse = ai.calls[0]!.input as ParseInput;
    expect(parse.profiles.some((p) => p.slug === 'silla-ruedas')).toBe(true);
  });

  it('la IA no recibe datos personales aunque haya sesión', async () => {
    const ai = fakeAi({ parsed: route() });
    const { app, ask } = await setup(ai);
    const u = await newUser(app, await getTestDb());
    await ask({ message: 'Del Pilar a la Aljafería' }, u.token);
    const sent = JSON.stringify(ai.calls.map((c) => c.input));
    expect(sent).not.toContain(u.id);
    expect(sent).not.toContain('@');
  });

  it('devuelve la pregunta de la IA tal cual', async () => {
    const { ask } = await setup(
      fakeAi({ parsed: { kind: 'question', text: '¿Vas a pie o en silla?' } }),
    );
    const res = await ask({ message: 'Quiero ir al Pilar' });
    expect(res.body).toEqual({ kind: 'question', text: '¿Vas a pie o en silla?' });
  });

  it('ruta sin destino → «¿A dónde quieres ir?»', async () => {
    const { ask } = await setup(fakeAi({ parsed: route({ destination: null }) }));
    expect((await ask({ message: 'Salgo del Pilar' })).body).toEqual({
      kind: 'question',
      text: '¿A dónde quieres ir?',
    });
  });

  it('"mi ubicación" sin here → pregunta literal de origen', async () => {
    const { ask } = await setup(fakeAi({ parsed: route({ origin: 'mi ubicación' }) }));
    expect((await ask({ message: 'Llévame a la Aljafería' })).body).toEqual({
      kind: 'question',
      text: '¿Desde dónde sales? Escribe una dirección o pulsa "Usar mi ubicación".',
    });
  });

  it('origen nulo sin here → la misma pregunta de origen', async () => {
    const { ask } = await setup(fakeAi({ parsed: route({ origin: null }) }));
    expect((await ask({ message: 'A la Aljafería' })).body.text).toMatch(/^¿Desde dónde sales\?/);
  });

  it('"mi ubicación" con here → usa here como origen', async () => {
    const here = { lon: -0.88, lat: 41.65 };
    const { ask, ors } = await setup(fakeAi({ parsed: route({ origin: 'mi ubicación' }) }));
    const res = await ask({ message: 'Llévame a la Aljafería', here });
    expect(res.body.from).toEqual({ label: 'Mi ubicación', ...here });
    expect(ors.autocompleteCalls).toEqual(['la Aljafería']);
  });

  it('lugar no encontrado → «No encuentro "X" en Zaragoza…»', async () => {
    const { ask } = await setup(fakeAi({ parsed: route({ destination: 'Plaza Inventada' }) }));
    expect((await ask({ message: 'a Plaza Inventada' })).body).toEqual({
      kind: 'question',
      text: 'No encuentro "Plaza Inventada" en Zaragoza. ¿Puedes darme otra referencia?',
    });
  });

  it('perfil desconocido de la IA → usa profileSlug y si no el primero activo', async () => {
    const { ask } = await setup(fakeAi({ parsed: route({ profile: 'patinete' }) }));
    expect((await ask({ message: 'x', profileSlug: 'carrito' })).body.profile).toBe('carrito');
    const db = await getTestDb();
    const [first] = await db
      .select()
      .from(mobilityProfiles)
      .where(eq(mobilityProfiles.active, true))
      .orderBy(mobilityProfiles.sortOrder)
      .limit(1);
    expect((await ask({ message: 'x' })).body.profile).toBe(first!.slug);
  });

  it('evitar_pendientes con silla → maxInclinePct 4 en la petición a ORS; con baja visión no cambia nada', async () => {
    const { ask, ors } = await setup(
      fakeAi({ parsed: route({ preferences: ['evitar_pendientes', 'evitar_bordillos'] }) }),
    );
    const res = await ask({ message: 'x' });
    expect(res.body.overrides).toEqual({ maxInclinePct: 4, maxKerbM: 0.02 });
    const restr = (ors.calls[0]!.body.options as { profile_params: { restrictions: object } })
      .profile_params.restrictions;
    expect(restr).toEqual({ maximum_incline: 4, maximum_sloped_kerb: 0.02 });

    const blind = await setup(
      fakeAi({ parsed: route({ profile: 'baja-vision', preferences: ['evitar_pendientes'] }) }),
    );
    const r2 = await blind.ask({ message: 'x' });
    expect(r2.body.overrides).toEqual({});
    expect(blind.ors.calls[0]!.orsProfile).toBe('foot-walking');
  });

  it('con sesión y mismo perfil guardado, la base son sus ajustes', async () => {
    const ai = fakeAi({ parsed: route({ preferences: ['evitar_pendientes'] }) });
    const { app, ask } = await setup(ai);
    const db = await getTestDb();
    const u = await newUser(app, db);
    const [silla] = await db
      .select()
      .from(mobilityProfiles)
      .where(eq(mobilityProfiles.slug, 'silla-ruedas'));
    await db.insert(userMobility).values({
      userId: u.id,
      profileId: silla!.id,
      overrides: { maxInclinePct: 3, maxKerbM: 0.05 },
    });
    const res = await ask({ message: 'x' }, u.token);
    // pendiente: min(3, 4) = 3; bordillo: su valor guardado (no pidió evitar bordillos).
    expect(res.body.overrides).toEqual({ maxInclinePct: 3, maxKerbM: 0.05 });
  });

  it('explicación fallida → route con explanation null', async () => {
    const { ask } = await setup(fakeAi({ parsed: route(), explanation: unavailable() }));
    const res = await ask({ message: 'x' });
    expect(res.status).toBe(200);
    expect(res.body.kind).toBe('route');
    expect(res.body.explanation).toBeNull();
  });

  it('IA no disponible al interpretar → 503 con el texto', async () => {
    const { ask } = await setup(fakeAi({ parsed: unavailable() }));
    const res = await ask({ message: 'x' });
    expect(res.status).toBe(503);
    expect(res.body.error).toBe(
      'El asistente no está disponible ahora. Cierra esta ventana y busca la ruta con el formulario «¿A dónde vas?».',
    );
  });

  it('message vacío, de más de 500 o history de más de 6 → 400', async () => {
    const { ask } = await setup(fakeAi({ parsed: route() }));
    expect((await ask({ message: '   ' })).status).toBe(400);
    expect((await ask({ message: 'a'.repeat(501) })).status).toBe(400);
    const history = Array.from({ length: 7 }, () => ({ role: 'user', text: 'hola' }));
    expect((await ask({ message: 'x', history })).status).toBe(400);
  });

  it('token inválido → se trata como visitante (no 401)', async () => {
    const { ask } = await setup(fakeAi({ parsed: route() }));
    expect((await ask({ message: 'x' }, 'token-falso')).status).toBe(200);
  });

  it('limita a 10 peticiones cada 5 minutos', async () => {
    const { ask } = await setup(
      fakeAi({ parsed: { kind: 'question', text: '¿?' } }),
      () => undefined,
      10,
    );
    for (let i = 0; i < 10; i++) expect((await ask({ message: 'x' })).status).toBe(200);
    const res = await ask({ message: 'x' });
    expect(res.status).toBe(429);
    expect(res.body.error).toBe('Has hecho muchas preguntas seguidas. Espera unos minutos.');
  });

  describe('aseos y plazas PMR del Ayuntamiento', () => {
    const aseo = (sourceId: string, title: string, lon: number, lat: number) => ({
      layerSlug: 'aseos',
      sourceId,
      location: { x: lon, y: lat },
      title,
      address: 'Calle Prueba, 1',
      properties: { accesibilidad: 'Accesible para silla de ruedas', horario: '10 a 20 h' },
    });
    const mercado = { label: 'Mercado Central, Zaragoza', lon: -0.8806, lat: 41.6555 };

    it('«¿aseos cerca del Mercado Central?» devuelve los 3 más cercanos a menos de 2 km, ordenados', async () => {
      const db = await getTestDb();
      await db
        .insert(officialFeatures)
        .values([
          aseo('1', 'Lejos', -0.95, 41.62),
          aseo('2', 'Segundo', -0.878, 41.656),
          aseo('3', 'Primero', -0.8805, 41.6556),
          aseo('4', 'Tercero', -0.875, 41.657),
          aseo('5', 'Cuarto', -0.87, 41.66),
        ]);
      const ai = fakeAi({ parsed: { kind: 'places', layer: 'aseos', near: 'Mercado Central' } });
      const { ask } = await setup(ai, (ors) => {
        ors.placesByText = { 'Mercado Central': [mercado] };
      });
      const res = await ask({ message: '¿Hay aseos accesibles cerca del Mercado Central?' });
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        kind: 'places',
        layer: 'aseos',
        layerName: 'aseos públicos',
        near: mercado,
      });
      expect(res.body.places.map((p: { title: string }) => p.title)).toEqual([
        'Primero',
        'Segundo',
        'Tercero',
      ]);
      expect(res.body.places[0]).toEqual({
        title: 'Primero',
        address: 'Calle Prueba, 1',
        lon: expect.any(Number),
        lat: expect.any(Number),
        distanceM: expect.any(Number),
        details: 'Accesible para silla de ruedas · 10 a 20 h',
      });
      expect(res.body.places[0].distanceM).toBeLessThan(20);
      // No se pide explicación ni ruta.
      expect(ai.calls.map((c) => c.op)).toEqual(['parseRouteRequest']);
    });

    it('«cerca de mí» usa here; sin here pregunta dónde', async () => {
      const db = await getTestDb();
      await db.insert(officialFeatures).values([
        {
          layerSlug: 'aparcamiento-pmr',
          sourceId: 'p',
          location: { x: -0.8806, y: 41.6555 },
          title: 'Plaza PMR · Coso, 1',
          address: 'Coso, 1',
          properties: { plazas: 2 },
        },
      ]);
      const ai = fakeAi({
        parsed: { kind: 'places', layer: 'aparcamiento-pmr', near: 'mi ubicación' },
      });
      const { ask } = await setup(ai);
      const sin = await ask({ message: 'plazas pmr cerca de mí' });
      expect(sin.body).toEqual({
        kind: 'question',
        text: expect.stringContaining('¿Cerca de dónde?'),
      });
      const con = await ask({
        message: 'plazas pmr cerca de mí',
        here: { lon: -0.8806, lat: 41.6556 },
      });
      expect(con.body.near.label).toBe('tu ubicación');
      expect(con.body.places).toEqual([
        expect.objectContaining({ title: 'Plaza PMR · Coso, 1', details: '2 plazas' }),
      ]);
    });

    it('sin nada a menos de 2 km, la lista va vacía', async () => {
      const db = await getTestDb();
      await db.insert(officialFeatures).values([aseo('1', 'Lejos', -0.95, 41.62)]);
      const ai = fakeAi({ parsed: { kind: 'places', layer: 'aseos', near: 'mi ubicación' } });
      const { ask } = await setup(ai);
      const res = await ask({ message: 'aseos cerca', here: { lon: -0.8806, lat: 41.6556 } });
      expect(res.body.places).toEqual([]);
    });
  });
});
