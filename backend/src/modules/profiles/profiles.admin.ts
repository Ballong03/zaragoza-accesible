import { and, asc, count, eq, max, ne, sql } from 'drizzle-orm';
import { Router } from 'express';
import { z } from 'zod';
import type { Db } from '../../db/client.js';
import { mobilityProfiles, userMobility, type MobilityProfile } from '../../db/schema.js';
import { HttpError } from '../../middleware/error-handler.js';
import { requireAuth } from '../../middleware/require-auth.js';
import { requireRole } from '../../middleware/require-role.js';
import { parseBody } from '../../middleware/validate.js';
import { slugify, uniqueSlug } from '../common/slug.js';
import { overridesSchema } from '../routing/routing.schemas.js';

export type AdminProfile = MobilityProfile & { usersCount: number };

const settingsSchema = overridesSchema.extend({
  orsProfile: z.enum(['wheelchair', 'foot-walking'], { error: 'Tipo de ruta no válido' }),
  preference: z.enum(['recommended', 'shortest']).optional(),
  speedKmh: z
    .number({ error: 'La velocidad debe ser un número' })
    .min(1, { error: 'La velocidad debe estar entre 1 y 8 km/h' })
    .max(8, { error: 'La velocidad debe estar entre 1 y 8 km/h' })
    .optional(),
});
const fields = {
  name: z.string().trim().min(2, { error: 'El nombre debe tener entre 2 y 50 caracteres' }).max(50),
  icon: z
    .string()
    .trim()
    .min(1, { error: 'Elige un icono' })
    .max(8)
    .refine((s) => !/[<>]/.test(s), { error: 'El icono no puede contener < ni >' }),
  description: z.string().trim().max(200),
  settings: settingsSchema,
  active: z.boolean(),
  sortOrder: z.number().int().min(0),
};
const createSchema = z.object({
  ...fields,
  description: fields.description.default(''),
  active: fields.active.default(true),
  sortOrder: fields.sortOrder.optional(),
});
const patchSchema = z.object(fields).partial();
const idSchema = z.coerce.number().int().positive();

const NOT_FOUND = 'Perfil no encontrado.';
/** Serializa desactivar/borrar perfiles para que nunca se queden todos inactivos. */
const PROFILES_LOCK = 42_002;
const LAST_ACTIVE = 'Debe quedar al menos un perfil activo.';

/** Para un perfil a pie no tienen sentido los límites de pendiente y bordillo. */
const clean = (s: z.infer<typeof settingsSchema>) =>
  s.orsProfile === 'foot-walking'
    ? {
        orsProfile: s.orsProfile,
        ...(s.preference ? { preference: s.preference } : {}),
        ...(s.speedKmh ? { speedKmh: s.speedKmh } : {}),
      }
    : s;

async function withCounts(db: Db, id?: number): Promise<AdminProfile[]> {
  const rows = await db
    .select({
      p: mobilityProfiles,
      usersCount: sql<number>`count(${userMobility.userId})`.mapWith(Number),
    })
    .from(mobilityProfiles)
    .leftJoin(userMobility, eq(userMobility.profileId, mobilityProfiles.id))
    .where(id ? eq(mobilityProfiles.id, id) : undefined)
    .groupBy(mobilityProfiles.id)
    .orderBy(asc(mobilityProfiles.sortOrder));
  return rows.map((r) => ({ ...r.p, usersCount: r.usersCount }));
}

async function otherActive(db: Db, id: number): Promise<number> {
  const [{ n } = { n: 0 }] = await db
    .select({ n: count() })
    .from(mobilityProfiles)
    .where(and(eq(mobilityProfiles.active, true), ne(mobilityProfiles.id, id)));
  return n;
}

function parseId(raw: string): number {
  const id = idSchema.safeParse(raw);
  if (!id.success) throw new HttpError(404, NOT_FOUND);
  return id.data;
}

export function adminProfilesRoutes(deps: { db: Db; jwtSecret: string }): Router {
  const { db } = deps;
  const router = Router();
  router.use(requireAuth(deps), requireRole('admin'));

  router.get('/', async (_req, res) => {
    res.json({ profiles: await withCounts(db) });
  });

  router.post('/', async (req, res) => {
    const input = parseBody(createSchema, req.body);
    const taken = new Set(
      (await db.select({ slug: mobilityProfiles.slug }).from(mobilityProfiles)).map((r) => r.slug),
    );
    const [{ top } = { top: 0 }] = await db
      .select({ top: max(mobilityProfiles.sortOrder) })
      .from(mobilityProfiles);
    const [created] = await db
      .insert(mobilityProfiles)
      .values({
        ...input,
        settings: clean(input.settings),
        slug: uniqueSlug(slugify(input.name), taken),
        sortOrder: input.sortOrder ?? (top ?? 0) + 1,
      })
      .returning();
    res.status(201).json((await withCounts(db, created!.id))[0]);
  });

  router.patch('/:id', async (req, res) => {
    const id = parseId(String(req.params.id));
    const patch = parseBody(patchSchema, req.body);
    await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(${PROFILES_LOCK})`);
      const t = tx as unknown as Db;
      const current = await t.query.mobilityProfiles.findFirst({
        where: eq(mobilityProfiles.id, id),
      });
      if (!current) throw new HttpError(404, NOT_FOUND);
      if (patch.active === false && current.active && (await otherActive(t, id)) === 0) {
        throw new HttpError(409, LAST_ACTIVE);
      }
      await t
        .update(mobilityProfiles)
        .set({ ...patch, ...(patch.settings ? { settings: clean(patch.settings) } : {}) })
        .where(eq(mobilityProfiles.id, id));
    });
    res.json((await withCounts(db, id))[0]);
  });

  router.delete('/:id', async (req, res) => {
    const id = parseId(String(req.params.id));
    await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(${PROFILES_LOCK})`);
      const t = tx as unknown as Db;
      const current = await t.query.mobilityProfiles.findFirst({
        where: eq(mobilityProfiles.id, id),
      });
      if (!current) throw new HttpError(404, NOT_FOUND);
      const [{ used } = { used: 0 }] = await t
        .select({ used: count() })
        .from(userMobility)
        .where(eq(userMobility.profileId, id));
      if (used > 0)
        throw new HttpError(409, 'Hay usuarios con este perfil: desactívalo en lugar de borrarlo.');
      if (current.active && (await otherActive(t, id)) === 0) throw new HttpError(409, LAST_ACTIVE);
      await t.delete(mobilityProfiles).where(eq(mobilityProfiles.id, id));
    });
    res.status(204).end();
  });

  return router;
}
