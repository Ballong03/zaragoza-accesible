import { asc, eq } from 'drizzle-orm';
import { Router } from 'express';
import type { Db } from '../../db/client.js';
import { mobilityProfiles, type MobilityProfile } from '../../db/schema.js';

export type PublicProfile = Pick<
  MobilityProfile,
  'slug' | 'name' | 'icon' | 'description' | 'settings'
>;

export async function listActiveProfiles(db: Db): Promise<PublicProfile[]> {
  return db
    .select({
      slug: mobilityProfiles.slug,
      name: mobilityProfiles.name,
      icon: mobilityProfiles.icon,
      description: mobilityProfiles.description,
      settings: mobilityProfiles.settings,
    })
    .from(mobilityProfiles)
    .where(eq(mobilityProfiles.active, true))
    .orderBy(asc(mobilityProfiles.sortOrder));
}

/** Perfil activo por slug, o null si no existe o está desactivado. */
export async function findActiveProfile(db: Db, slug: string): Promise<MobilityProfile | null> {
  const row = await db.query.mobilityProfiles.findFirst({ where: eq(mobilityProfiles.slug, slug) });
  return row && row.active ? row : null;
}

export function profilesRoutes(db: Db): Router {
  const router = Router();
  router.get('/', async (_req, res) => {
    res.json({ profiles: await listActiveProfiles(db) });
  });
  return router;
}
