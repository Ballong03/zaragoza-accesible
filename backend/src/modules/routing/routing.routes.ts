import { Router } from 'express';
import { z } from 'zod';
import { HttpError } from '../../middleware/error-handler.js';
import type { Db } from '../../db/client.js';
import { parseBody } from '../../middleware/validate.js';
import type { OrsClient, Place } from './ors-client.js';
import { routeRequestSchema } from './routing.schemas.js';
import { computeRoute, orsToHttpError, OUTSIDE_ZARAGOZA } from './routing.service.js';
import { cleanPlaces, isInZaragoza, shortLabel } from './zaragoza.js';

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
const MAX_QUERY_LENGTH = 200;
const CACHE_SIZE = 500;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

const reverseQuerySchema = z.object({
  lon: z.coerce.number({ error: 'La longitud debe ser un número' }).finite(),
  lat: z.coerce.number({ error: 'La latitud debe ser un número' }).finite(),
});

/** Búsqueda de direcciones limitada a Zaragoza. */
export function geocodeRoutes(deps: { ors: OrsClient }): Router {
  const router = Router();
  // Caché en memoria: la cuota gratuita de búsquedas de ORS es pequeña y se repiten mucho.
  const cache = new Map<string, { places: Place[]; at: number }>();

  router.get('/', async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (q.length < MIN_QUERY_LENGTH) {
      res.json({ results: [] });
      return;
    }
    if (q.length > MAX_QUERY_LENGTH) throw new HttpError(400, 'La búsqueda es demasiado larga.');
    const key = q.toLowerCase();
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < CACHE_TTL_MS) {
      res.json({ results: hit.places });
      return;
    }
    try {
      const places = cleanPlaces((await deps.ors.autocomplete(q)).filter(isInZaragoza));
      cache.delete(key);
      cache.set(key, { places, at: Date.now() });
      if (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value!);
      res.json({ results: places });
    } catch (err) {
      throw orsToHttpError(err);
    }
  });

  router.get('/reverse', async (req, res) => {
    const point = parseBody(reverseQuerySchema, req.query);
    if (!isInZaragoza(point)) throw new HttpError(400, OUTSIDE_ZARAGOZA);
    try {
      const label = await deps.ors.reverse(point);
      res.json({ label: label && shortLabel(label) });
    } catch (err) {
      throw orsToHttpError(err);
    }
  });

  return router;
}
