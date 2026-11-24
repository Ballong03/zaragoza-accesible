import { asc, eq } from 'drizzle-orm';
import { Router } from 'express';
import type { Db } from '../../db/client.js';
import { reportTypes, type ReportType } from '../../db/schema.js';

export type PublicReportType = Pick<ReportType, 'slug' | 'name' | 'icon' | 'blocksPath'>;

export const toPublicType = (t: ReportType): PublicReportType => ({
  slug: t.slug,
  name: t.name,
  icon: t.icon,
  blocksPath: t.blocksPath,
});

export function reportTypesRoutes(db: Db): Router {
  const router = Router();
  router.get('/', async (_req, res) => {
    const rows = await db
      .select()
      .from(reportTypes)
      .where(eq(reportTypes.active, true))
      .orderBy(asc(reportTypes.sortOrder));
    res.json({ types: rows.map(toPublicType) });
  });
  return router;
}
