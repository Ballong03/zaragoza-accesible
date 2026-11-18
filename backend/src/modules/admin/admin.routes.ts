import { count } from 'drizzle-orm';
import { Router } from 'express';
import type { Db } from '../../db/client.js';
import { users } from '../../db/schema.js';
import { requireAuth } from '../../middleware/require-auth.js';
import { requireRole } from '../../middleware/require-role.js';

export function adminRoutes(deps: { db: Db; jwtSecret: string }): Router {
  const router = Router();
  router.use(requireAuth(deps), requireRole('admin'));

  router.get('/stats', async (_req, res) => {
    const [row] = await deps.db.select({ users: count() }).from(users);
    res.json({ users: row?.users ?? 0 });
  });

  return router;
}
