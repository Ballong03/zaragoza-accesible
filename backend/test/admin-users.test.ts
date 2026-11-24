import { eq } from 'drizzle-orm';
import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '../src/db/client.js';
import { reports, users } from '../src/db/schema.js';
import { closeTestDb, resetDb } from './helpers/db.js';
import { insertReport } from './helpers/reports.js';
import { makeTestApp } from './helpers/test-app.js';
import { newUser } from './helpers/users.js';

let app: Express;
let db: Db;
let admin: { token: string; id: string; email: string };
beforeAll(async () => {
  ({ app, db } = await makeTestApp());
});
beforeEach(async () => {
  await resetDb(db);
  admin = await newUser(app, db, 'admin');
});
afterAll(closeTestDb);

const as = (token: string) => ({
  get: (url: string) => request(app).get(url).set('Authorization', `Bearer ${token}`),
  patch: (url: string, body: object) =>
    request(app).patch(url).set('Authorization', `Bearer ${token}`).send(body),
});

describe('/api/admin/users', () => {
  it('lista usuarios paginados con recuentos de avisos', async () => {
    const ana = await newUser(app, db);
    await newUser(app, db);
    const r1 = await insertReport(db, { lon: -0.88, lat: 41.65, status: 'aceptado' });
    const r2 = await insertReport(db, { lon: -0.88, lat: 41.65, status: 'pendiente' });
    await db.update(reports).set({ userId: ana.id }).where(eq(reports.id, r1.id));
    await db.update(reports).set({ userId: ana.id }).where(eq(reports.id, r2.id));
    await db.update(users).set({ rejectedReports: 3 }).where(eq(users.id, ana.id));
    const res = await as(admin.token).get('/api/admin/users?pageSize=2');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ total: 3, page: 1, pageSize: 2 });
    expect(res.body.items).toHaveLength(2);
    const all = await as(admin.token).get('/api/admin/users');
    const a = all.body.items.find((u: { id: string }) => u.id === ana.id);
    expect(a).toMatchObject({
      reportsSent: 2,
      reportsAccepted: 1,
      rejectedReports: 3,
      role: 'user',
      blocked: false,
    });
    expect(a.passwordHash).toBeUndefined();
  });

  it('q filtra por nombre o email sin distinguir mayúsculas', async () => {
    const ana = await newUser(app, db);
    await db.update(users).set({ name: 'Ana Pérez' }).where(eq(users.id, ana.id));
    await newUser(app, db);
    const byName = await as(admin.token).get('/api/admin/users?q=pérez');
    expect(byName.body.items.map((u: { id: string }) => u.id)).toEqual([ana.id]);
    const byEmail = await as(admin.token).get(
      `/api/admin/users?q=${ana.email.toUpperCase().slice(0, 8)}`,
    );
    expect(byEmail.body.items.map((u: { id: string }) => u.id)).toContain(ana.id);
  });

  it('filtros role=admin y blocked=true', async () => {
    const u = await newUser(app, db);
    await db.update(users).set({ blocked: true }).where(eq(users.id, u.id));
    expect(
      (await as(admin.token).get('/api/admin/users?role=admin')).body.items.map(
        (x: { id: string }) => x.id,
      ),
    ).toEqual([admin.id]);
    expect(
      (await as(admin.token).get('/api/admin/users?blocked=true')).body.items.map(
        (x: { id: string }) => x.id,
      ),
    ).toEqual([u.id]);
  });

  it('bloquear a un usuario → su token recibe 403; desbloquear → 200', async () => {
    const u = await newUser(app, db);
    const res = await as(admin.token).patch(`/api/admin/users/${u.id}`, { blocked: true });
    expect(res.status).toBe(200);
    expect(res.body.blocked).toBe(true);
    expect((await as(u.token).get('/api/auth/me')).status).toBe(403);
    await as(admin.token).patch(`/api/admin/users/${u.id}`, { blocked: false });
    expect((await as(u.token).get('/api/auth/me')).status).toBe(200);
  });

  it('sus avisos pendientes siguen en la cola tras bloquearlo', async () => {
    const u = await newUser(app, db);
    const r = await insertReport(db, { lon: -0.88, lat: 41.65, status: 'pendiente' });
    await db.update(reports).set({ userId: u.id }).where(eq(reports.id, r.id));
    await as(admin.token).patch(`/api/admin/users/${u.id}`, { blocked: true });
    const queue = await as(admin.token).get('/api/admin/reports?status=pendiente');
    expect(queue.body.reports.map((x: { id: string }) => x.id)).toContain(r.id);
  });

  it('cambiar rol a admin y de vuelta a user', async () => {
    const u = await newUser(app, db);
    expect(
      (await as(admin.token).patch(`/api/admin/users/${u.id}`, { role: 'admin' })).body.role,
    ).toBe('admin');
    expect(
      (await as(admin.token).patch(`/api/admin/users/${u.id}`, { role: 'user' })).body.role,
    ).toBe('user');
  });

  it('un admin no puede bloquearse ni quitarse el rol a sí mismo → 409', async () => {
    const block = await as(admin.token).patch(`/api/admin/users/${admin.id}`, { blocked: true });
    expect(block.status).toBe(409);
    expect(block.body.error).toBe('No puedes cambiar tu propia cuenta.');
    expect(
      (await as(admin.token).patch(`/api/admin/users/${admin.id}`, { role: 'user' })).status,
    ).toBe(409);
  });

  it('un admin puede degradar o bloquear a otro admin si queda al menos uno activo', async () => {
    const other = await newUser(app, db, 'admin');
    expect(
      (await as(admin.token).patch(`/api/admin/users/${other.id}`, { role: 'user' })).status,
    ).toBe(200);
    const third = await newUser(app, db, 'admin');
    expect(
      (await as(admin.token).patch(`/api/admin/users/${third.id}`, { blocked: true })).status,
    ).toBe(200);
  });

  it('el último admin activo no puede ser degradado por otro admin bloqueado-desbloqueado', async () => {
    const other = await newUser(app, db, 'admin');
    await as(admin.token).patch(`/api/admin/users/${other.id}`, { blocked: true });
    // admin es el único activo; other se desbloquea por BD pero antes intentamos que admin se degrade
    const res = await as(admin.token).patch(`/api/admin/users/${other.id}`, { role: 'user' });
    expect(res.status).toBe(200);
    // other ya no es admin; ahora intentamos bloquear al único admin desde... nadie puede: comprobación directa del servicio
    const { updateUserAsAdmin } = await import('../src/modules/admin/users.admin.js');
    await expect(
      updateUserAsAdmin(db, other.id, admin.id, { blocked: true }),
    ).rejects.toMatchObject({
      status: 409,
      message: 'Debe quedar al menos un administrador activo.',
    });
  });

  it('un usuario normal → 403; id inexistente → 404; cuerpo vacío → 400', async () => {
    const u = await newUser(app, db);
    expect((await as(u.token).get('/api/admin/users')).status).toBe(403);
    const missing = await as(admin.token).patch(
      '/api/admin/users/00000000-0000-4000-8000-000000000000',
      { blocked: true },
    );
    expect(missing.status).toBe(404);
    expect(missing.body.error).toBe('Usuario no encontrado.');
    expect((await as(admin.token).patch(`/api/admin/users/${u.id}`, {})).status).toBe(400);
  });

  it('dos admins degradándose a la vez no dejan la app sin administradores', async () => {
    const other = await newUser(app, db, 'admin');
    const [a, b] = await Promise.all([
      as(admin.token).patch(`/api/admin/users/${other.id}`, { role: 'user' }),
      as(other.token).patch(`/api/admin/users/${admin.id}`, { blocked: true }),
    ]);
    // Una gana (200); la otra recibe 409 (último admin) o 403 (ya no es admin): nunca las dos 200.
    expect([a.status, b.status].filter((st) => st === 200)).toHaveLength(1);
    expect([a.status, b.status].filter((st) => st !== 200)[0]).toBeOneOf([403, 409]);
    const active = await db.select().from(users).where(eq(users.role, 'admin'));
    expect(active.filter((u) => !u.blocked).length).toBe(1);
  });
});
