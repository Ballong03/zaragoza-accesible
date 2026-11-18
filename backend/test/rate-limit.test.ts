import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { closeTestDb, getTestDb, resetDb } from './helpers/db.js';
import { testConfig } from './helpers/test-app.js';

afterAll(closeTestDb);
beforeEach(async () => resetDb(await getTestDb()));

describe('límite de intentos en /api/auth', () => {
  it('responde 429 en español cuando se superan los intentos de login', async () => {
    const app = createApp({ config: testConfig(), db: await getTestDb(), authRateLimit: 3 });
    const body = { email: 'nadie@mail.com', password: 'clave-incorrecta' };
    for (let i = 0; i < 3; i++) {
      expect((await request(app).post('/api/auth/login').send(body)).status).toBe(401);
    }
    const res = await request(app).post('/api/auth/login').send(body);
    expect(res.status).toBe(429);
    expect(res.body).toEqual({
      error: 'Demasiados intentos. Espera unos minutos y vuelve a intentarlo.',
    });
  });

  it('el límite también se aplica al registro', async () => {
    const app = createApp({ config: testConfig(), db: await getTestDb(), authRateLimit: 1 });
    await request(app).post('/api/auth/register').send({});
    expect((await request(app).post('/api/auth/register').send({})).status).toBe(429);
  });

  it('/api/auth/me no cuenta para el límite', async () => {
    const app = createApp({ config: testConfig(), db: await getTestDb(), authRateLimit: 1 });
    for (let i = 0; i < 3; i++) {
      expect((await request(app).get('/api/auth/me')).status).toBe(401);
    }
  });

  it('por defecto permite 20 intentos cada 15 minutos', async () => {
    const app = createApp({ config: testConfig(), db: await getTestDb() });
    const res = await request(app).post('/api/auth/login').send({});
    expect(res.headers['ratelimit-policy']).toBe('20;w=900');
  });
});
