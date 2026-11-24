import { and, count, eq, lt } from 'drizzle-orm';
import { Router } from 'express';
import type { Db } from '../../db/client.js';
import { reports, users } from '../../db/schema.js';
import { todayInMadrid } from '../reports/admin-reports.service.js';
import { requireAuth } from '../../middleware/require-auth.js';
import { requireRole } from '../../middleware/require-role.js';

export function adminRoutes(deps: { db: Db; jwtSecret: string }): Router {
  const router = Router();
  router.use(requireAuth(deps), requireRole('admin'));

  router.get('/stats', async (_req, res) => {
    const db = deps.db;
    const n = async (q: Promise<{ n: number }[]>) => (await q)[0]?.n ?? 0;
    const byStatus = (status: 'pendiente' | 'aceptado' | 'resuelto') =>
      n(db.select({ n: count() }).from(reports).where(eq(reports.status, status)));
    res.json({
      users: await n(db.select({ n: count() }).from(users)),
      blockedUsers: await n(db.select({ n: count() }).from(users).where(eq(users.blocked, true))),
      reports: {
        pendiente: await byStatus('pendiente'),
        aceptado: await byStatus('aceptado'),
        resuelto: await byStatus('resuelto'),
        revisar: await n(
          db
            .select({ n: count() })
            .from(reports)
            .where(
              and(eq(reports.status, 'aceptado'), lt(reports.expectedEndDate, todayInMadrid())),
            ),
        ),
      },
    });
  });

  return router;
}
