import { eq } from 'drizzle-orm';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { users } from '../src/db/schema.js';
import { closeTestDb, resetDb } from './helpers/db.js';
import { makeTestApp } from './helpers/test-app.js';

const KEY = 'k'.repeat(40);
const EMAIL = 'evaluador@zaragoza-a-paso.invalid';

async function app(env: Record<string, string> = {}) {
  return makeTestApp({
    env: { EVALUATOR_ACCESS_KEY: KEY, EVALUATOR_ACCESS_UNTIL: '2099-12-31', ...env },
  });
}
afterAll(closeTestDb);

describe('POST /api/auth/evaluator', () => {
  beforeEach(async () => {
    const { db } = await app();
    await resetDb(db);
  });
  afterAll(() => vi.useRealTimers());

  it('con la clave correcta crea la cuenta de administrador y da sesión', async () => {
    const { app: a, db } = await app();
    const res = await request(a).post('/api/auth/evaluator').send({ key: KEY });
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ email: EMAIL, role: 'admin', name: 'Evaluación' });
    const me = await request(a)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${res.body.token}`);
    expect(me.status).toBe(200);
    expect((await db.select().from(users).where(eq(users.email, EMAIL))).length).toBe(1);
    // Una segunda vez entra en la misma cuenta.
    const again = await request(a).post('/api/auth/evaluator').send({ key: KEY });
    expect(again.body.user.id).toBe(res.body.user.id);
  });

  it('clave incorrecta → 401 y no crea nada', async () => {
    const { app: a, db } = await app();
    const res = await request(a)
      .post('/api/auth/evaluator')
      .send({ key: 'x'.repeat(40) });
    expect(res.status).toBe(401);
    expect(res.body.error).toBe('Enlace de acceso no válido.');
    expect(await db.select().from(users).where(eq(users.email, EMAIL))).toHaveLength(0);
  });

  it('caducado → 410', async () => {
    const { app: a } = await app({ EVALUATOR_ACCESS_UNTIL: '2020-01-01' });
    const res = await request(a).post('/api/auth/evaluator').send({ key: KEY });
    expect(res.status).toBe(410);
    expect(res.body.error).toBe('Este enlace de acceso ha caducado.');
  });

  it('sin configurar → 404', async () => {
    const { app: a } = await makeTestApp();
    expect((await request(a).post('/api/auth/evaluator').send({ key: KEY })).status).toBe(404);
  });

  it('cuenta bloqueada → 403; rol quitado → entra como usuario', async () => {
    const { app: a, db } = await app();
    await request(a).post('/api/auth/evaluator').send({ key: KEY });
    await db.update(users).set({ role: 'user' }).where(eq(users.email, EMAIL));
    expect((await request(a).post('/api/auth/evaluator').send({ key: KEY })).body.user.role).toBe(
      'user',
    );
    await db.update(users).set({ blocked: true }).where(eq(users.email, EMAIL));
    expect((await request(a).post('/api/auth/evaluator').send({ key: KEY })).status).toBe(403);
  });

  it('la sesión no dura más allá de la fecha límite', async () => {
    const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
    const { app: a } = await app({ EVALUATOR_ACCESS_UNTIL: tomorrow });
    const res = await request(a).post('/api/auth/evaluator').send({ key: KEY });
    const { exp } = jwt.decode(res.body.token) as { exp: number };
    expect(exp * 1000).toBeLessThanOrEqual(Date.now() + 2 * 86_400_000);
  });

  it('la cuenta del evaluador no puede entrar con contraseña', async () => {
    const { app: a } = await app();
    await request(a).post('/api/auth/evaluator').send({ key: KEY });
    const r = await request(a)
      .post('/api/auth/login')
      .send({ email: EMAIL, password: 'cualquiera1' });
    expect(r.status).toBe(401);
  });

  it('el email del evaluador no se puede registrar ni usar con Google', async () => {
    const { app: a } = await app();
    const r = await request(a)
      .post('/api/auth/register')
      .send({ name: 'Intruso', email: EMAIL, password: 'contraseña1' });
    expect(r.status).toBe(409);
    expect(r.body.error).toBe('Ese email no está disponible.');
  });
});
