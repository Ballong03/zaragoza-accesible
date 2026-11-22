import { eq } from 'drizzle-orm';
import { Router } from 'express';
import { z } from 'zod';
import type { Db } from '../../db/client.js';
import { mobilityProfiles, userMobility } from '../../db/schema.js';
import { HttpError } from '../../middleware/error-handler.js';
import { requireAuth } from '../../middleware/require-auth.js';
import { parseBody } from '../../middleware/validate.js';
import { findActiveProfile } from '../profiles/profiles.routes.js';
import { overridesSchema } from '../routing/routing.schemas.js';
import { INVALID_PROFILE } from '../routing/routing.service.js';

const saveSchema = z.object({
  profile: z.string().trim().min(1, { error: 'Elige un perfil de movilidad' }),
  overrides: overridesSchema.default({}),
});

export function mobilityRoutes(deps: { db: Db; jwtSecret: string }): Router {
  const router = Router();
  router.use(requireAuth(deps));

  router.get('/', async (req, res) => {
    const [row] = await deps.db
      .select({ profile: mobilityProfiles.slug, overrides: userMobility.overrides })
      .from(userMobility)
      .innerJoin(mobilityProfiles, eq(mobilityProfiles.id, userMobility.profileId))
      .where(eq(userMobility.userId, req.user!.id));
    res.json(row ?? { profile: null, overrides: {} });
  });

  router.put('/', async (req, res) => {
    const input = parseBody(saveSchema, req.body);
    const profile = await findActiveProfile(deps.db, input.profile);
    if (!profile) throw new HttpError(400, INVALID_PROFILE);
    await deps.db
      .insert(userMobility)
      .values({ userId: req.user!.id, profileId: profile.id, overrides: input.overrides })
      .onConflictDoUpdate({
        target: userMobility.userId,
        set: { profileId: profile.id, overrides: input.overrides },
      });
    res.json({ profile: profile.slug, overrides: input.overrides });
  });

  return router;
}
