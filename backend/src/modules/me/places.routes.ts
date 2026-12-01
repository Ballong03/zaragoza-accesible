import { and, asc, count, eq, sql } from 'drizzle-orm';
import { Router } from 'express';
import { z } from 'zod';
import type { Db } from '../../db/client.js';
import { savedPlaces, type SavedPlace } from '../../db/schema.js';
import { HttpError } from '../../middleware/error-handler.js';
import { requireAuth } from '../../middleware/require-auth.js';
import { parseBody } from '../../middleware/validate.js';
import { isInZaragoza } from '../routing/zaragoza.js';

export const MAX_PLACES = 10;
const OUTSIDE = 'El lugar debe estar en Zaragoza.';
const DUPLICATE = 'Ya tienes un lugar con ese nombre.';
const LIMIT = `Solo puedes guardar ${MAX_PLACES} lugares. Borra alguno para añadir otro.`;
const NOT_FOUND = 'Lugar no encontrado.';

const name = z
  .string()
  .trim()
  .min(1, { error: 'Escribe un nombre para el lugar' })
  .max(40, { error: 'El nombre no puede superar 40 caracteres' });
const place = z.object({
  lon: z.number().finite(),
  lat: z.number().finite(),
  label: z.string().trim().min(1).max(200),
});
const createSchema = z.object({ name, place });
const updateSchema = z
  .object({ name: name.optional(), place: place.optional() })
  .refine((v) => v.name !== undefined || v.place !== undefined, {
    error: 'No hay nada que cambiar',
  });

type PublicPlace = Pick<SavedPlace, 'id' | 'name' | 'label' | 'lon' | 'lat'>;
const toPublic = (p: SavedPlace): PublicPlace => ({
  id: p.id,
  name: p.name,
  label: p.label,
  lon: p.lon,
  lat: p.lat,
});

function checkInside(p: z.infer<typeof place> | undefined): void {
  if (p && !isInZaragoza(p)) throw new HttpError(400, OUTSIDE);
}

function parseId(raw: string | undefined): number {
  if (!raw || !/^\d+$/.test(raw)) throw new HttpError(404, NOT_FOUND);
  return Number(raw);
}

function isUniqueViolation(err: unknown): boolean {
  const e = err as { code?: string; cause?: { code?: string } };
  return e?.code === '23505' || e?.cause?.code === '23505';
}

/** Lugares guardados de la persona con sesión (`/api/me/places`). */
export function placesRoutes(deps: { db: Db; jwtSecret: string }): Router {
  const router = Router();
  router.use(requireAuth(deps));

  router.get('/', async (req, res) => {
    const rows = await deps.db
      .select()
      .from(savedPlaces)
      .where(eq(savedPlaces.userId, req.user!.id))
      .orderBy(asc(sql`lower(${savedPlaces.name})`));
    res.json({ places: rows.map(toPublic) });
  });

  router.post('/', async (req, res) => {
    const input = parseBody(createSchema, req.body);
    checkInside(input.place);
    const userId = req.user!.id;
    try {
      const created = await deps.db.transaction(async (tx) => {
        // Un candado por persona: dos altas a la vez no pueden pasar del límite.
        await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${userId}))`);
        const [{ n }] = (await tx
          .select({ n: count() })
          .from(savedPlaces)
          .where(eq(savedPlaces.userId, userId))) as [{ n: number }];
        if (n >= MAX_PLACES) throw new HttpError(409, LIMIT);
        const [row] = await tx
          .insert(savedPlaces)
          .values({ userId, name: input.name, ...input.place })
          .returning();
        return row!;
      });
      res.status(201).json(toPublic(created));
    } catch (err) {
      if (isUniqueViolation(err)) throw new HttpError(409, DUPLICATE);
      throw err;
    }
  });

  router.patch('/:id', async (req, res) => {
    const id = parseId(req.params['id']);
    const input = parseBody(updateSchema, req.body);
    checkInside(input.place);
    try {
      const [row] = await deps.db
        .update(savedPlaces)
        .set({ ...(input.name ? { name: input.name } : {}), ...(input.place ?? {}) })
        .where(and(eq(savedPlaces.id, id), eq(savedPlaces.userId, req.user!.id)))
        .returning();
      if (!row) throw new HttpError(404, NOT_FOUND);
      res.json(toPublic(row));
    } catch (err) {
      if (isUniqueViolation(err)) throw new HttpError(409, DUPLICATE);
      throw err;
    }
  });

  router.delete('/:id', async (req, res) => {
    const id = parseId(req.params['id']);
    const [row] = await deps.db
      .delete(savedPlaces)
      .where(and(eq(savedPlaces.id, id), eq(savedPlaces.userId, req.user!.id)))
      .returning({ id: savedPlaces.id });
    if (!row) throw new HttpError(404, NOT_FOUND);
    res.status(204).end();
  });

  return router;
}
