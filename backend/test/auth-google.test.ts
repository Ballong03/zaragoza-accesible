import { eq } from 'drizzle-orm';
import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '../src/db/client.js';
import { users } from '../src/db/schema.js';
import { createGoogleVerifier } from '../src/modules/auth/google-verifier.js';
import { closeTestDb, resetDb } from './helpers/db.js';
import { fakeGoogle } from './helpers/fake-google.js';
import { makeTestApp } from './helpers/test-app.js';

const ID = (
  o: Partial<{ sub: string; email: string; emailVerified: boolean; name: string | null }>,
) => ({
  sub: 'g-1',
  email: 'ana@gmail.com',
  emailVerified: true,
  name: 'Ana García',
  ...o,
});

const google = fakeGoogle({
  ana: ID({}),
  anaOtroEmail: ID({ email: 'ana.nueva@gmail.com' }),
  sinNombre: ID({ sub: 'g-2', email: 'pepe.lopez@gmail.com', name: null }),
  nombreLargo: ID({ sub: 'g-3', email: 'largo@gmail.com', name: 'x'.repeat(120) }),
  noVerificado: ID({ sub: 'g-4', email: 'nv@gmail.com', emailVerified: false }),
  otroSub: ID({ sub: 'g-9' }),
  mayusculas: ID({ sub: 'g-5', email: '  Luis.Perez@Gmail.COM ' }),
  evaluador: ID({ sub: 'g-ev', email: 'evaluador@zaragoza-a-paso.invalid' }),
  invalido: new Error('Wrong recipient, payload audience != requiredAudience'),
});

let app: Express;
let db: Db;
beforeAll(async () => {
  ({ app, db } = await makeTestApp({ google }));
});
beforeEach(() => resetDb(db));
afterAll(closeTestDb);

const gLogin = (credential: unknown, a: Express = app) =>
  request(a).post('/api/auth/google').send({ credential });
const pwLogin = (email: string, password: string) =>
  request(app).post('/api/auth/login').send({ email, password });
const countUsers = async () => (await db.select().from(users)).length;

describe('POST /api/auth/google', () => {
  it('crea la cuenta con nombre y email de Google, sin contraseña, y responde 201 con sesión', async () => {
    const res = await gLogin('ana');
    expect(res.status).toBe(201);
    expect(typeof res.body.token).toBe('string');
    expect(res.body.user).toEqual({
      id: expect.any(String),
      name: 'Ana García',
      email: 'ana@gmail.com',
      role: 'user',
      loginMethods: ['google'],
    });
    const row = await db.query.users.findFirst({ where: eq(users.email, 'ana@gmail.com') });
    expect(row?.passwordHash).toBeNull();
    expect(row?.googleSub).toBe('g-1');
    const me = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${res.body.token}`);
    expect(me.status).toBe(200);
    expect(me.body.user.loginMethods).toEqual(['google']);
  });

  it('si no trae nombre usa la parte del email antes de la @; recorta a 80', async () => {
    expect((await gLogin('sinNombre')).body.user.name).toBe('pepe.lopez');
    expect((await gLogin('nombreLargo')).body.user.name).toBe('x'.repeat(80));
  });

  it('con un sub ya conocido entra (200) aunque Google traiga otro email, y no cambia el email guardado', async () => {
    const first = await gLogin('ana');
    const res = await gLogin('anaOtroEmail');
    expect(res.status).toBe(200);
    expect(res.body.user.id).toBe(first.body.user.id);
    expect(res.body.user.email).toBe('ana@gmail.com');
    expect(await countUsers()).toBe(1);
  });

  it('une con una cuenta de contraseña del mismo email: guarda el sub, borra la contraseña y el login con contraseña ya da 401', async () => {
    const reg = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Ana', email: 'ana@gmail.com', password: 'contraseña1' });
    expect((await pwLogin('ana@gmail.com', 'contraseña1')).status).toBe(200);

    const res = await gLogin('ana');
    expect(res.status).toBe(200);
    expect(res.body.user.id).toBe(reg.body.user.id);
    expect(res.body.user.name).toBe('Ana');
    expect(res.body.user.loginMethods).toEqual(['google']);
    const row = await db.query.users.findFirst({ where: eq(users.id, reg.body.user.id) });
    expect(row?.passwordHash).toBeNull();
    expect(row?.googleSub).toBe('g-1');

    const pw = await pwLogin('ana@gmail.com', 'contraseña1');
    expect(pw.status).toBe(401);
    expect(pw.body.error).toBe('Email o contraseña incorrectos');
  });

  it('al unir, las sesiones abiertas con la contraseña anterior dejan de valer y la de Google sí vale', async () => {
    const reg = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Intruso', email: 'ana@gmail.com', password: 'contraseña1' });
    const oldToken = reg.body.token as string;
    // Token emitido claramente antes de la unión (los iat de JWT van en segundos).
    await new Promise((r) => setTimeout(r, 1100));
    const res = await gLogin('ana');
    expect(res.status).toBe(200);
    const meOld = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${oldToken}`);
    expect(meOld.status).toBe(401);
    const meNew = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${res.body.token}`);
    expect(meNew.status).toBe(200);
    // Entrar otra vez con Google no invalida la sesión de Google ya abierta.
    await new Promise((r) => setTimeout(r, 1100));
    await gLogin('ana');
    const meAgain = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${res.body.token}`);
    expect(meAgain.status).toBe(200);
  });

  it('email ya unido a otra cuenta de Google → 409 y no cambia nada', async () => {
    const first = await gLogin('ana');
    const res = await gLogin('otroSub');
    expect(res.status).toBe(409);
    expect(res.body.error).toBe('Este email ya está unido a otra cuenta de Google.');
    const row = await db.query.users.findFirst({ where: eq(users.id, first.body.user.id) });
    expect(row?.googleSub).toBe('g-1');
    expect(await countUsers()).toBe(1);
  });

  it('email no verificado → 401 y no crea nada', async () => {
    await request(app)
      .post('/api/auth/register')
      .send({ name: 'NV', email: 'nv@gmail.com', password: 'contraseña1' });
    const res = await gLogin('noVerificado');
    expect(res.status).toBe(401);
    expect(res.body.error).toBe('Tu cuenta de Google no tiene el email verificado.');
    expect(await countUsers()).toBe(1);
    expect((await pwLogin('nv@gmail.com', 'contraseña1')).status).toBe(200);
  });

  it('token inválido, de otra app o caducado → 401 y no crea nada', async () => {
    for (const c of ['invalido', 'desconocido']) {
      const res = await gLogin(c);
      expect(res.status).toBe(401);
      expect(res.body.error).toBe('No se ha podido verificar tu cuenta de Google.');
    }
    expect(await countUsers()).toBe(0);
  });

  it('cuenta bloqueada → 403', async () => {
    const first = await gLogin('ana');
    await db.update(users).set({ blocked: true }).where(eq(users.id, first.body.user.id));
    const res = await gLogin('ana');
    expect(res.status).toBe(403);
    expect(res.body.error).toBe('Tu cuenta está bloqueada');
    expect(res.body.token).toBeUndefined();
  });

  it('una cuenta de contraseña bloqueada no se une → 403 y conserva su contraseña', async () => {
    await request(app)
      .post('/api/auth/register')
      .send({ name: 'Ana', email: 'ana@gmail.com', password: 'contraseña1' });
    await db.update(users).set({ blocked: true }).where(eq(users.email, 'ana@gmail.com'));
    const res = await gLogin('ana');
    expect(res.status).toBe(403);
    const row = await db.query.users.findFirst({ where: eq(users.email, 'ana@gmail.com') });
    expect(row?.googleSub).toBeNull();
    expect(row?.passwordHash).not.toBeNull();
  });

  it('sin GOOGLE_CLIENT_ID → 503', async () => {
    const { app: sinGoogle } = await makeTestApp({ google: null });
    const res = await gLogin('ana', sinGoogle);
    expect(res.status).toBe(503);
    expect(res.body.error).toBe('El acceso con Google no está disponible ahora.');
  });

  it('credential vacío o enorme → 400', async () => {
    expect((await gLogin('')).status).toBe(400);
    expect((await gLogin('a'.repeat(4097))).status).toBe(400);
    expect((await gLogin(undefined)).status).toBe(400);
    expect((await gLogin(42)).status).toBe(400);
  });

  it('dos peticiones a la vez para la misma cuenta nueva crean una sola cuenta', async () => {
    const [a, b] = await Promise.all([gLogin('ana'), gLogin('ana')]);
    expect([a.status, b.status].sort()).toEqual([200, 201]);
    expect(a.body.user.id).toBe(b.body.user.id);
    expect(await countUsers()).toBe(1);
  });

  it('GET /api/auth/me y login devuelven loginMethods', async () => {
    const reg = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Eva', email: 'eva@mail.com', password: 'contraseña1' });
    expect(reg.body.user.loginMethods).toEqual(['password']);
    const lg = await pwLogin('eva@mail.com', 'contraseña1');
    expect(lg.body.user.loginMethods).toEqual(['password']);
    const me = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${lg.body.token}`);
    expect(me.body.user.loginMethods).toEqual(['password']);
  });

  it('el email de Google se normaliza (mayúsculas y espacios)', async () => {
    const res = await gLogin('mayusculas');
    expect(res.status).toBe(201);
    expect(res.body.user.email).toBe('luis.perez@gmail.com');
  });

  it('una cuenta solo de Google no entra con contraseña', async () => {
    await gLogin('ana');
    const pw = await pwLogin('ana@gmail.com', 'cualquiera1');
    expect(pw.status).toBe(401);
    expect(pw.body.error).toBe('Email o contraseña incorrectos');
  });

  it('el email reservado del evaluador no entra con Google → 409', async () => {
    const { app: conEval } = await makeTestApp({
      google,
      env: { EVALUATOR_ACCESS_KEY: 'k'.repeat(40), EVALUATOR_ACCESS_UNTIL: '2099-12-31' },
    });
    const r = await gLogin('evaluador', conEval);
    expect(r.status).toBe(409);
    expect(r.body.error).toBe('Ese email no está disponible.');
  });

  it('la base de datos exige contraseña o cuenta de Google', async () => {
    await expect(
      db.insert(users).values({ name: 'Nadie', email: 'nadie@mail.com' }),
    ).rejects.toThrow();
  });
});

describe('createGoogleVerifier', () => {
  it('sin clientId devuelve null', () => {
    expect(createGoogleVerifier(undefined)).toBeNull();
    expect(createGoogleVerifier('')).toBeNull();
  });

  it('verifica con la audiencia del clientId y devuelve la identidad', async () => {
    const verifyIdToken = vi.fn().mockResolvedValue({
      getPayload: () => ({ sub: 's1', email: 'a@gmail.com', email_verified: true, name: 'A' }),
    });
    const v = createGoogleVerifier('cid.apps.googleusercontent.com', { verifyIdToken });
    expect(await v!.verify('tok')).toEqual({
      sub: 's1',
      email: 'a@gmail.com',
      emailVerified: true,
      name: 'A',
    });
    expect(verifyIdToken).toHaveBeenCalledWith({
      idToken: 'tok',
      audience: 'cid.apps.googleusercontent.com',
    });
  });

  it('lanza si el token no trae sub o email', async () => {
    const verifyIdToken = vi.fn().mockResolvedValue({ getPayload: () => ({ sub: 's1' }) });
    const v = createGoogleVerifier('cid', { verifyIdToken });
    await expect(v!.verify('tok')).rejects.toThrow();
  });
});
