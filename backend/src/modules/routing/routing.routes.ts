import { Router } from 'express';
import type { Db } from '../../db/client.js';
import { parseBody } from '../../middleware/validate.js';
import type { OrsClient } from './ors-client.js';
import { routeRequestSchema } from './routing.schemas.js';
import { computeRoute } from './routing.service.js';

export function routingRoutes(deps: { db: Db; ors: OrsClient }): Router {
  const router = Router();
  router.post('/', async (req, res) => {
    const input = parseBody(routeRequestSchema, req.body);
    res.json(
      await computeRoute(deps, {
        from: input.from,
        to: input.to,
        profileSlug: input.profile,
        overrides: input.overrides,
      }),
    );
  });
  return router;
}
