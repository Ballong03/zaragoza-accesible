import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { OrsError } from '../src/modules/routing/ors-client.js';
import { closeTestDb, getTestDb } from './helpers/db.js';
import { fakeOrs, type FakeOrs } from './helpers/fake-ors.js';
import { testConfig } from './helpers/test-app.js';

afterAll(closeTestDb);

async function setup(configure: (ors: FakeOrs) => void = () => undefined) {
  const ors = fakeOrs();
  let autocompleteCalls = 0;
  const original = ors.autocomplete.bind(ors);
  ors.autocomplete = async (t) => {
    autocompleteCalls++;
    return original(t);
  };
  configure(ors);
  const app = createApp({ config: testConfig(), db: await getTestDb(), ors });
  return { ors, app, calls: () => autocompleteCalls };
}

describe('GET /api/geocode', () => {
  it('devuelve los lugares con label, lon y lat', async () => {
    const { app } = await setup((o) => {
      o.places = [
        { label: 'Palacio de la Aljafería, Zaragoza, España', lon: -0.8967, lat: 41.6565 },
      ];
    });
    const res = await request(app).get('/api/geocode').query({ q: 'Aljafer' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      results: [{ label: 'Palacio de la Aljafería, Zaragoza', lon: -0.8967, lat: 41.6565 }],
    });
  });

  it('quita «, España», descarta las direcciones repetidas y devuelve como mucho 4', async () => {
    const { app } = await setup((o) => {
      o.places = [
        { label: 'Calle de Ramiro I de Aragón, Zaragoza, España', lon: -0.9, lat: 41.65 },
        { label: 'Calle de Ramiro I de Aragon, Zaragoza, España', lon: -0.9001, lat: 41.6501 },
        { label: 'CALLE DE RAMIRO I DE ARAGÓN, Zaragoza, España', lon: -0.9002, lat: 41.6502 },
        { label: 'Plaza de España, Zaragoza, España', lon: -0.88, lat: 41.65 },
        { label: 'Calle A, Zaragoza, España', lon: -0.88, lat: 41.65 },
        { label: 'Calle B, Zaragoza, España', lon: -0.88, lat: 41.65 },
        { label: 'Calle C, Zaragoza, España', lon: -0.88, lat: 41.65 },
      ];
    });
    const res = await request(app).get('/api/geocode').query({ q: 'Ramiro' });
    expect(res.body.results.map((r: { label: string }) => r.label)).toEqual([
      'Calle de Ramiro I de Aragón, Zaragoza',
      'Plaza de España, Zaragoza',
      'Calle A, Zaragoza',
      'Calle B, Zaragoza',
    ]);
  });

  it('con menos de 3 caracteres responde [] sin llamar a ORS', async () => {
    const { app, calls } = await setup();
    const res = await request(app).get('/api/geocode').query({ q: ' al ' });
    expect(res.body).toEqual({ results: [] });
    expect(calls()).toBe(0);
    expect((await request(app).get('/api/geocode')).body).toEqual({ results: [] });
  });

  it('descarta resultados fuera de Zaragoza', async () => {
    const { app } = await setup((o) => {
      o.places = [
        { label: 'Calle Mayor, Madrid', lon: -3.7038, lat: 40.4168 },
        { label: 'Calle Mayor, Zaragoza', lon: -0.878, lat: 41.654 },
      ];
    });
    const res = await request(app).get('/api/geocode').query({ q: 'Calle Mayor' });
    expect(res.body.results.map((r: { label: string }) => r.label)).toEqual([
      'Calle Mayor, Zaragoza',
    ]);
  });

  it('ORS saturado → 503', async () => {
    const { app } = await setup((o) => {
      o.autocomplete = async () => {
        throw new OrsError('rate-limited', 'x');
      };
    });
    expect((await request(app).get('/api/geocode').query({ q: 'Pilar' })).status).toBe(503);
  });
});

describe('caché del buscador', () => {
  it('la misma búsqueda (sin distinguir mayúsculas) solo llama una vez a ORS', async () => {
    const { app, calls } = await setup((o) => {
      o.places = [{ label: 'Plaza del Pilar, Zaragoza', lon: -0.878, lat: 41.656 }];
    });
    await request(app).get('/api/geocode').query({ q: 'Pilar' });
    const second = await request(app).get('/api/geocode').query({ q: ' pilar ' });
    expect(second.body.results).toHaveLength(1);
    expect(calls()).toBe(1);
  });

  it('rechaza búsquedas de más de 200 caracteres sin llamar a ORS', async () => {
    const { app, calls } = await setup();
    const res = await request(app)
      .get('/api/geocode')
      .query({ q: 'a'.repeat(201) });
    expect(res.status).toBe(400);
    expect(calls()).toBe(0);
  });
});

describe('GET /api/geocode/reverse', () => {
  it('devuelve la etiqueta sin «, España», o null si ORS no encuentra nada', async () => {
    const { app } = await setup((o) => {
      o.reverseLabel = 'Basílica del Pilar, Zaragoza, España';
    });
    const res = await request(app)
      .get('/api/geocode/reverse')
      .query({ lon: '-0.878', lat: '41.656' });
    expect(res.body).toEqual({ label: 'Basílica del Pilar, Zaragoza' });
    const none = await setup();
    expect(
      (await request(none.app).get('/api/geocode/reverse').query({ lon: '-0.878', lat: '41.656' }))
        .body,
    ).toEqual({
      label: null,
    });
  });

  it('fuera de Zaragoza o coordenadas no válidas → 400', async () => {
    const { app } = await setup();
    const out = await request(app)
      .get('/api/geocode/reverse')
      .query({ lon: '-3.70', lat: '40.41' });
    expect(out.status).toBe(400);
    expect(out.body.error).toBe('El origen y el destino deben estar dentro de Zaragoza.');
    expect(
      (await request(app).get('/api/geocode/reverse').query({ lon: 'abc', lat: '41.6' })).status,
    ).toBe(400);
  });
});
