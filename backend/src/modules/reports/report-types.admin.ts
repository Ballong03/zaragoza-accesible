import { asc, count, eq, max, sql } from 'drizzle-orm';
import { Router } from 'express';
import { z } from 'zod';
import type { Db } from '../../db/client.js';
import { reports, reportTypes, type ReportType } from '../../db/schema.js';
import { HttpError } from '../../middleware/error-handler.js';
import { requireAuth } from '../../middleware/require-auth.js';
import { requireRole } from '../../middleware/require-role.js';
import { parseBody } from '../../middleware/validate.js';
import { slugify, uniqueSlug } from '../common/slug.js';

export type AdminReportType = ReportType & { reportsCount: number };

const fields = {
  name: z.string().trim().min(2, { error: 'El nombre debe tener entre 2 y 50 caracteres' }).max(50),
  icon: z
    .string()
    .trim()
    .min(1, { error: 'Elige un icono' })
    .max(8, { error: 'El icono es demasiado largo' })
    .refine((s) => !/[<>]/.test(s), { error: 'El icono no puede contener < ni >' }),
  blocksPath: z.boolean(),
  radiusM: z
    .number()
    .int()
    .min(0, { error: 'El radio va de 0 a 100 m' })
    .max(100, { error: 'El radio va de 0 a 100 m' }),
  active: z.boolean(),
  sortOrder: z.number().int().min(0),
};
const createSchema = z.object({
  ...fields,
  radiusM: fields.radiusM.default(0),
  active: fields.active.default(true),
  sortOrder: fields.sortOrder.optional(),
});
const patchSchema = z.object(fields).partial();
const idSchema = z.coerce.number().int().positive();

const NOT_FOUND = 'Tipo de aviso no encontrado.';
const RADIUS_REQUIRED = 'Un tipo que desvía rutas necesita un radio de 1 a 100 m.';

async function withCounts(db: Db, where?: ReturnType<typeof eq>): Promise<AdminReportType[]> {
  const rows = await db
    .select({ type: reportTypes, reportsCount: sql<number>`count(${reports.id})`.mapWith(Number) })
    .from(reportTypes)
    .leftJoin(reports, eq(reports.typeId, reportTypes.id))
    .where(where)
    .groupBy(reportTypes.id)
    .orderBy(asc(reportTypes.sortOrder));
  return rows.map((r) => ({ ...r.type, reportsCount: r.reportsCount }));
}

function parseId(raw: string): number {
  const id = idSchema.safeParse(raw);
  if (!id.success) throw new HttpError(404, NOT_FOUND);
  return id.data;
}

export function adminReportTypesRoutes(deps: { db: Db; jwtSecret: string }): Router {
  const { db } = deps;
  const router = Router();
  router.use(requireAuth(deps), requireRole('admin'));

  router.get('/', async (_req, res) => {
    res.json({ types: await withCounts(db) });
  });

  router.post('/', async (req, res) => {
    const input = parseBody(createSchema, req.body);
    if (input.blocksPath && input.radiusM < 1) throw new HttpError(400, RADIUS_REQUIRED);
    const taken = new Set(
      (await db.select({ slug: reportTypes.slug }).from(reportTypes)).map((r) => r.slug),
    );
    const [{ top } = { top: 0 }] = await db
      .select({ top: max(reportTypes.sortOrder) })
      .from(reportTypes);
    const [created] = await db
      .insert(reportTypes)
      .values({
        ...input,
        slug: uniqueSlug(slugify(input.name), taken),
        radiusM: input.blocksPath ? input.radiusM : 0,
        sortOrder: input.sortOrder ?? (top ?? 0) + 1,
      })
      .returning();
    const [withCount] = await withCounts(db, eq(reportTypes.id, created!.id));
    res.status(201).json(withCount);
  });

  router.patch('/:id', async (req, res) => {
    const id = parseId(String(req.params.id));
    const patch = parseBody(patchSchema, req.body);
    const current = await db.query.reportTypes.findFirst({ where: eq(reportTypes.id, id) });
    if (!current) throw new HttpError(404, NOT_FOUND);
    const blocks = patch.blocksPath ?? current.blocksPath;
    if (blocks && (patch.radiusM ?? current.radiusM) < 1) throw new HttpError(400, RADIUS_REQUIRED);
    await db
      .update(reportTypes)
      .set({ ...patch, radiusM: blocks ? (patch.radiusM ?? current.radiusM) : 0 })
      .where(eq(reportTypes.id, id));
    const [updated] = await withCounts(db, eq(reportTypes.id, id));
    res.json(updated);
  });

  router.delete('/:id', async (req, res) => {
    const id = parseId(String(req.params.id));
    const [{ used } = { used: 0 }] = await db
      .select({ used: count() })
      .from(reports)
      .where(eq(reports.typeId, id));
    if (used > 0)
      throw new HttpError(409, 'Este tipo tiene avisos: desactívalo en lugar de borrarlo.');
    const deleted = await db
      .delete(reportTypes)
      .where(eq(reportTypes.id, id))
      .returning({ id: reportTypes.id });
    if (!deleted.length) throw new HttpError(404, NOT_FOUND);
    res.status(204).end();
  });

  return router;
}
