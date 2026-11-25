import { and, eq, sql, type SQL } from 'drizzle-orm';
import { Router } from 'express';
import type { Db } from '../../db/client.js';
import { officialFeatures, officialLayers } from '../../db/schema.js';
import { HttpError } from '../../middleware/error-handler.js';
import { requireAuth } from '../../middleware/require-auth.js';
import { requireRole } from '../../middleware/require-role.js';
import { LAYER_SLUGS, type LayerSlug } from './sources.js';
import { syncAll } from './sync.js';

const NOT_FOUND = 'Capa no encontrada.';
const todayInMadrid = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });

/** Las obras terminadas no se muestran aunque la última sincronización sea anterior a su fin. */
const visible = (slug: string): SQL | undefined =>
  slug === 'obras'
    ? sql`(${officialFeatures.properties}->>'fin' IS NULL OR ${officialFeatures.properties}->>'fin' >= ${todayInMadrid()})`
    : undefined;

export function officialLayersRoutes(deps: { db: Db }): Router {
  const router = Router();

  router.get('/', async (_req, res) => {
    const layers = await deps.db.select().from(officialLayers);
    const counts = await Promise.all(
      LAYER_SLUGS.map(async (slug) => {
        const [row] = await deps.db
          .select({ n: sql<number>`count(*)::int` })
          .from(officialFeatures)
          .where(and(eq(officialFeatures.layerSlug, slug), visible(slug)));
        return row?.n ?? 0;
      }),
    );
    res.json({
      layers: LAYER_SLUGS.flatMap((slug, i) => {
        const l = layers.find((x) => x.slug === slug);
        return l
          ? [
              {
                slug,
                name: l.name,
                count: counts[i],
                syncedAt: l.syncedAt?.toISOString() ?? null,
                sourceUpdatedAt: l.sourceUpdatedAt?.toISOString() ?? null,
                sourceUrl: l.sourceUrl,
                lastError: l.lastError,
              },
            ]
          : [];
      }),
    });
  });

  router.get('/:slug/features', async (req, res) => {
    const slug = String(req.params.slug);
    if (!LAYER_SLUGS.includes(slug as LayerSlug)) throw new HttpError(404, NOT_FOUND);
    const features = await deps.db
      .select({
        id: officialFeatures.id,
        lon: sql<number>`ST_X(${officialFeatures.location})`.mapWith(Number),
        lat: sql<number>`ST_Y(${officialFeatures.location})`.mapWith(Number),
        title: officialFeatures.title,
        address: officialFeatures.address,
        properties: officialFeatures.properties,
        line: officialFeatures.line,
      })
      .from(officialFeatures)
      .where(and(eq(officialFeatures.layerSlug, slug), visible(slug)))
      .orderBy(officialFeatures.id);
    // Los datos cambian una vez al día: el navegador puede reutilizarlos durante una hora.
    res.set('Cache-Control', 'public, max-age=3600');
    res.json({ features });
  });

  return router;
}

export function adminOfficialRoutes(deps: {
  db: Db;
  jwtSecret: string;
  fetchFn?: typeof fetch;
}): Router {
  const router = Router();
  router.use(requireAuth(deps), requireRole('admin'));
  router.post('/sync', async (_req, res) => {
    res.json({ results: await syncAll(deps.db, deps.fetchFn ?? fetch) });
  });
  return router;
}
