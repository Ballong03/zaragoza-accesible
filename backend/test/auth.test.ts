import { eq } from 'drizzle-orm';
import type { Express } from 'express';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '../src/db/client.js';
import { users } from '../src/db/schema.js';
import { closeTestDb, resetDb } from './helpers/db.js';
import { makeTestApp } from './helpers/test-app.js';

let app: Express;
let db: Db;
beforeAll(async () => {
  ({ app, db } = await makeTestApp());
});
beforeEach(() => resetDb(db));
afterAll(closeTestDb);

const ana = { name: 'Ana', email: 'ana@mail.com', password: 'contraseña1' };
const register = (body: object) => request(app).post('/api/auth/register').send(body);
const login = (body: object) => request(app).post('/api/auth/login').send(body);
const me = (token?: string) => {
  const r = request(app).get('/api/auth/me');
  return token ? r.set('Authorization', `Bearer ${token}`) : r;
};

describe('auth', () => {
  it('registra y devuelve token y usuario sin passwordHash', async () => {
    const res = await register(ana);
    expect(res.status).toBe(201);
    expect(typeof res.body.token).toBe('string');
    expect(res.body.user).toEqual({
      id: expect.any(String),
      name: 'Ana',
      email: 'ana@mail.com',
      role: 'user',
      loginMethods: ['password'],
    });
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|password_hash|\$2[aby]\$/);
  });

  it('guarda la contraseña con bcrypt coste 12', async () => {
    await register(ana);
    const [row] = await db.select().from(users).where(eq(users.email, 'ana@mail.com'));
    expect(row!.passwordHash).toMatch(/^\$2[aby]\$12\$/);
  });

  it('rechaza una contraseña de menos de 8 caracteres con 400', async () => {
    const res = await register({ ...ana, password: 'corta' });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Datos no válidos');
    expect(res.body.details).toHaveProperty('password');
  });

  it('rechaza un email no válido y un nombre vacío con 400', async () => {
    const res = await register({ name: '  ', email: 'no-es-email', password: 'contraseña1' });
    expect(res.status).toBe(400);
    expect(res.body.details).toHaveProperty('email');
    expect(res.body.details).toHaveProperty('name');
  });

  it('trata " Ana@Mail.com " y "ana@mail.com" como el mismo email', async () => {
    expect((await register({ ...ana, email: ' Ana@Mail.com ' })).status).toBe(201);
    const dup = await register(ana);
    expect(dup.status).toBe(409);
    expect(dup.body.error).toBe('Ya existe una cuenta con ese email');
    expect((await login({ email: 'ANA@mail.com', password: ana.password })).status).toBe(200);
  });

  it('login devuelve token y usuario', async () => {
    await register(ana);
    const res = await login({ email: ana.email, password: ana.password });
    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe('ana@mail.com');
    expect((await me(res.body.token)).status).toBe(200);
  });

  it('login con una contraseña incorrecta devuelve 401 con un mensaje genérico', async () => {
    await register(ana);
    const wrongPass = await login({ email: ana.email, password: 'otra-contraseña' });
    const noUser = await login({ email: 'nadie@mail.com', password: 'otra-contraseña' });
    expect(wrongPass.status).toBe(401);
    expect(noUser.status).toBe(401);
    expect(wrongPass.body.error).toBe('Email o contraseña incorrectos');
    expect(noUser.body.error).toBe(wrongPass.body.error);
  });

  it('/api/auth/me devuelve el usuario con un token válido y 401 sin token', async () => {
    const { body } = await register(ana);
    const ok = await me(body.token);
    expect(ok.status).toBe(200);
    expect(ok.body.user).toEqual(body.user);
    const none = await me();
    expect(none.status).toBe(401);
    expect(none.body.error).toBe('No autenticado');
  });

  it('un usuario bloqueado no puede iniciar sesión (403)', async () => {
    await register(ana);
    await db.update(users).set({ blocked: true }).where(eq(users.email, ana.email));
    const res = await login({ email: ana.email, password: ana.password });
    expect(res.status).toBe(403);
    expect(res.body.error).toBe('Tu cuenta está bloqueada');
  });

  it('un usuario bloqueado después de iniciar sesión recibe 403 con su token aún válido', async () => {
    const { body } = await register(ana);
    await db.update(users).set({ blocked: true }).where(eq(users.email, ana.email));
    const res = await me(body.token);
    expect(res.status).toBe(403);
    expect(res.body.error).toBe('Tu cuenta está bloqueada');
  });

  it('un token firmado con otro secreto devuelve 401', async () => {
    const { body } = await register(ana);
    const forged = jwt.sign({ sub: body.user.id }, 'otro-secreto-'.padEnd(40, 'y'));
    expect((await me(forged)).status).toBe(401);
  });

  it('un token caducado devuelve 401', async () => {
    const { body } = await register(ana);
    const { TEST_JWT_SECRET } = await import('./helpers/test-app.js');
    const expired = jwt.sign(
      { sub: body.user.id, exp: Math.floor(Date.now() / 1000) - 10 },
      TEST_JWT_SECRET,
    );
    expect((await me(expired)).status).toBe(401);
  });

  it('un token con sub que no es un uuid devuelve 401 (no 500)', async () => {
    const { TEST_JWT_SECRET } = await import('./helpers/test-app.js');
    expect((await me(jwt.sign({ sub: 'no-uuid' }, TEST_JWT_SECRET))).status).toBe(401);
  });
});
