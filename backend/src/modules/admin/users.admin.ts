import { and, count, desc, eq, ilike, ne, or, sql, type SQL } from 'drizzle-orm';
import { Router } from 'express';
import { z } from 'zod';
import type { Db } from '../../db/client.js';
import { users } from '../../db/schema.js';
import { HttpError } from '../../middleware/error-handler.js';
import { requireAuth } from '../../middleware/require-auth.js';
import { requireRole } from '../../middleware/require-role.js';
import { parseBody } from '../../middleware/validate.js';
import { paginationSchema, type Paged } from '../common/pagination.js';
import { UUID_RE } from '../reports/reports.service.js';

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: 'user' | 'admin';
  blocked: boolean;
  createdAt: string;
  reportsSent: number;
  reportsAccepted: number;
  rejectedReports: number;
}

const listSchema = paginationSchema.extend({
  q: z.string().trim().max(100).optional(),
  role: z.enum(['user', 'admin']).optional(),
  blocked: z.enum(['true', 'false']).optional(),
});
const patchSchema = z
  .object({ blocked: z.boolean().optional(), role: z.enum(['user', 'admin']).optional() })
  .refine((b) => b.blocked !== undefined || b.role !== undefined, {
    error: 'Indica blocked o role',
  });

const NOT_FOUND = 'Usuario no encontrado.';
export const ADMIN_LOCK = 42_001;

const selectAdminUsers = (db: Db) =>
  db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      role: users.role,
      blocked: users.blocked,
      createdAt: users.createdAt,
      rejectedReports: users.rejectedReports,
      reportsSent:
        sql<number>`(SELECT count(*) FROM "reports" r WHERE r."user_id" = "users"."id")`.mapWith(
          Number,
        ),
      reportsAccepted:
        sql<number>`(SELECT count(*) FROM "reports" r WHERE r."user_id" = "users"."id" AND r."status" IN ('aceptado', 'resuelto'))`.mapWith(
          Number,
        ),
    })
    .from(users);

type Row = Awaited<ReturnType<ReturnType<typeof selectAdminUsers>['execute']>>[number];
const toAdminUser = (r: Row): AdminUser => ({ ...r, createdAt: r.createdAt.toISOString() });

export async function listUsers(db: Db, q: z.infer<typeof listSchema>): Promise<Paged<AdminUser>> {
  const filters: (SQL | undefined)[] = [
    q.q ? or(ilike(users.name, `%${q.q}%`), ilike(users.email, `%${q.q}%`)) : undefined,
    q.role ? eq(users.role, q.role) : undefined,
    q.blocked ? eq(users.blocked, q.blocked === 'true') : undefined,
  ];
  const where = and(...filters);
  const [{ total } = { total: 0 }] = await db.select({ total: count() }).from(users).where(where);
  const rows = await selectAdminUsers(db)
    .where(where)
    .orderBy(desc(users.createdAt))
    .limit(q.pageSize)
    .offset((q.page - 1) * q.pageSize);
  return { items: rows.map(toAdminUser), total, page: q.page, pageSize: q.pageSize };
}

/** Bloquea/desbloquea o cambia el rol. Nunca a uno mismo ni dejando la app sin administradores activos. */
export async function updateUserAsAdmin(
  db: Db,
  actorId: string,
  targetId: string,
  patch: { blocked?: boolean; role?: 'user' | 'admin' },
): Promise<AdminUser> {
  if (!UUID_RE.test(targetId)) throw new HttpError(404, NOT_FOUND);
  if (actorId === targetId) throw new HttpError(409, 'No puedes cambiar tu propia cuenta.');

  return db.transaction(async (tx) => {
    // Serializa los cambios de rol/bloqueo: sin esto, dos admins degradándose a la vez
    // contarían cada uno "queda otro admin" y la app se quedaría sin ninguno.
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${ADMIN_LOCK})`);
    const target = await tx.query.users.findFirst({ where: eq(users.id, targetId) });
    if (!target) throw new HttpError(404, NOT_FOUND);
    const losesAdmin =
      target.role === 'admin' &&
      !target.blocked &&
      (patch.blocked === true || patch.role === 'user');
    if (losesAdmin) {
      const [{ others } = { others: 0 }] = await tx
        .select({ others: count() })
        .from(users)
        .where(and(eq(users.role, 'admin'), eq(users.blocked, false), ne(users.id, targetId)));
      if (others === 0) throw new HttpError(409, 'Debe quedar al menos un administrador activo.');
    }
    await tx.update(users).set(patch).where(eq(users.id, targetId));
    const [row] = await selectAdminUsers(tx as unknown as Db).where(eq(users.id, targetId));
    return toAdminUser(row!);
  });
}

export function adminUsersRoutes(deps: { db: Db; jwtSecret: string }): Router {
  const router = Router();
  router.use(requireAuth(deps), requireRole('admin'));
  router.get('/', async (req, res) => {
    res.json(await listUsers(deps.db, parseBody(listSchema, req.query)));
  });
  router.patch('/:id', async (req, res) => {
    const patch = parseBody(patchSchema, req.body);
    res.json(await updateUserAsAdmin(deps.db, req.user!.id, String(req.params.id), patch));
  });
  return router;
}
