import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Express } from 'express';
import { createApp } from '../src/app.js';
import { createDb } from '../src/db/client.js';
import { closeTestDb } from './helpers/db.js';
import { makeTestApp, testConfig } from './helpers/test-app.js';

let app: Express;
beforeAll(async () => {
  ({ app } = await makeTestApp());
});
afterAll(closeTestDb);

describe('health', () => {
  it('GET /api/health informa de que la base de datos y PostGIS responden', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'ok', db: 'ok' });
    expect(res.body.postgis).toMatch(/^3\./);
  });

  it('responde 503 si la base de datos no responde', async () => {
    const broken = createDb('postgres://za:za@localhost:1/nada');
    const res = await request(createApp({ config: testConfig(), db: broken.db })).get(
      '/api/health',
    );
    expect(res.status).toBe(503);
    expect(res.body).toMatchObject({ status: 'error', db: 'error' });
    await broken.close();
  });

  it('una ruta inexistente responde 404 con { error }', async () => {
    const res = await request(app).get('/api/no-existe');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'Ruta no encontrada' });
  });

  it('un JSON mal formado responde 400 con { error }', async () => {
    const res = await request(app)
      .post('/api/health')
      .set('Content-Type', 'application/json')
      .send('{mal');
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('JSON no válido');
  });
});

describe('tabla users', () => {
  it('existe con sus valores por defecto', async () => {
    const { db } = await makeTestApp();
    const { users } = await import('../src/db/schema.js');
    const [u] = await db
      .insert(users)
      .values({ name: 'Prueba', email: `p${Date.now()}@mail.com`, passwordHash: 'h' })
      .returning();
    expect(u).toMatchObject({ role: 'user', blocked: false, rejectedReports: 0 });
    expect(u!.id).toMatch(/^[0-9a-f-]{36}$/);
  });
});
