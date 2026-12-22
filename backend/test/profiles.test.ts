import { eq } from 'drizzle-orm';
import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../src/db/client.js';
import { mobilityProfiles } from '../src/db/schema.js';
import { closeTestDb } from './helpers/db.js';
import { makeTestApp } from './helpers/test-app.js';

let app: Express;
let db: Db;
beforeAll(async () => {
  ({ app, db } = await makeTestApp());
});
afterAll(closeTestDb);

describe('GET /api/profiles', () => {
  it('devuelve los 5 perfiles sembrados en orden', async () => {
    const res = await request(app).get('/api/profiles');
    expect(res.status).toBe(200);
    expect(res.body.profiles.map((p: { slug: string }) => p.slug)).toEqual([
      'silla-ruedas',
      'carrito',
      'persona-mayor',
      'muletas-andador',
      'baja-vision',
    ]);
    expect(res.body.profiles[0]).toMatchObject({ name: 'Silla de ruedas', icon: '♿' });
    expect(res.body.profiles[0].settings).toEqual({
      orsProfile: 'wheelchair',
      maxInclinePct: 6,
      maxKerbM: 0.03,
      speedKmh: 3.5,
    });
    expect(res.body.profiles[2].settings.preference).toBe('shortest');
    expect(res.body.profiles[4].settings).toEqual({ orsProfile: 'foot-walking', speedKmh: 3.5 });
    // Ritmo de cada perfil (migración 0009).
    expect(
      res.body.profiles.map((p: { settings: { speedKmh: number } }) => p.settings.speedKmh),
    ).toEqual([3.5, 4, 3, 2.5, 3.5]);
  });

  it('no incluye perfiles inactivos', async () => {
    await db
      .update(mobilityProfiles)
      .set({ active: false })
      .where(eq(mobilityProfiles.slug, 'carrito'));
    try {
      const res = await request(app).get('/api/profiles');
      expect(res.body.profiles).toHaveLength(4);
    } finally {
      await db
        .update(mobilityProfiles)
        .set({ active: true })
        .where(eq(mobilityProfiles.slug, 'carrito'));
    }
  });
});
