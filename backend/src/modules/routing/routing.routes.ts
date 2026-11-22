import { Router } from 'express';
import { z } from 'zod';
import { HttpError } from '../../middleware/error-handler.js';
import type { Db } from '../../db/client.js';
import { parseBody } from '../../middleware/validate.js';
import type { OrsClient } from './ors-client.js';
import { routeRequestSchema } from './routing.schemas.js';
import { computeRoute, orsToHttpError, OUTSIDE_ZARAGOZA } from './routing.service.js';
import { isInZaragoza } from './zaragoza.js';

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

const MIN_QUERY_LENGTH = 3;

const reverseQuerySchema = z.object({
  lon: z.coerce.number({ error: 'La longitud debe ser un número' }).finite(),
  lat: z.coerce.number({ error: 'La latitud debe ser un número' }).finite(),
});

/** Búsqueda de direcciones limitada a Zaragoza. */
export function geocodeRoutes(deps: { ors: OrsClient }): Router {
  const router = Router();

  router.get('/', async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (q.length < MIN_QUERY_LENGTH) {
      res.json({ results: [] });
      return;
    }
    try {
      const places = await deps.ors.autocomplete(q);
      res.json({ results: places.filter(isInZaragoza) });
    } catch (err) {
      throw orsToHttpError(err);
    }
  });

  router.get('/reverse', async (req, res) => {
    const point = parseBody(reverseQuerySchema, req.query);
    if (!isInZaragoza(point)) throw new HttpError(400, OUTSIDE_ZARAGOZA);
    try {
      res.json({ label: await deps.ors.reverse(point) });
    } catch (err) {
      throw orsToHttpError(err);
    }
  });

  return router;
}
