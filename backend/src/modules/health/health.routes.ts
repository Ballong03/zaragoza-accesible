import { sql } from 'drizzle-orm';
import { Router } from 'express';
import type { Db } from '../../db/client.js';

export function healthRoutes(db: Db): Router {
  const router = Router();
  router.get('/', async (_req, res) => {
    try {
      const result = await db.execute<{ version: string }>(
        sql`SELECT PostGIS_Lib_Version() AS version`,
      );
      res.json({ status: 'ok', db: 'ok', postgis: result.rows[0]?.version ?? null });
    } catch {
      res.status(503).json({ status: 'error', db: 'error' });
    }
  });
  return router;
}
