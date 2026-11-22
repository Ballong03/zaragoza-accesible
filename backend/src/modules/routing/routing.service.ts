import type { Db } from '../../db/client.js';
import type { MobilityOverrides } from '../../db/schema.js';
import { HttpError } from '../../middleware/error-handler.js';
import { findActiveProfile } from '../profiles/profiles.routes.js';
import { OrsError, type OrsClient } from './ors-client.js';
import { buildDirectionsBody, type RouteLevel } from './route-params.js';
import { toRouteResult, type RouteResult } from './route-analysis.js';
import { isInZaragoza, type LonLat } from './zaragoza.js';

export const OUTSIDE_ZARAGOZA = 'El origen y el destino deben estar dentro de Zaragoza.';
export const INVALID_PROFILE = 'Perfil de movilidad no válido.';
const NO_ROUTE = 'No hay ninguna ruta a pie entre esos puntos.';

/** Traduce un fallo de ORS a la respuesta HTTP que ve la persona usuaria. */
export function orsToHttpError(err: unknown): unknown {
  if (!(err instanceof OrsError)) return err;
  if (err.kind === 'rate-limited') {
    return new HttpError(503, 'El servicio de rutas está saturado. Inténtalo en un minuto.');
  }
  if (err.kind === 'no-route') return new HttpError(404, NO_ROUTE);
  return new HttpError(502, 'No se ha podido calcular la ruta ahora mismo. Inténtalo de nuevo.');
}

/**
 * Calcula la ruta del perfil y, si no existe, prueba niveles menos exigentes.
 * Solo se pasa al siguiente nivel cuando ORS dice que no hay ruta; cualquier otro fallo se propaga.
 */
export async function computeRoute(
  deps: { db: Db; ors: OrsClient },
  req: { from: LonLat; to: LonLat; profileSlug: string; overrides?: MobilityOverrides },
): Promise<RouteResult> {
  if (!isInZaragoza(req.from) || !isInZaragoza(req.to)) throw new HttpError(400, OUTSIDE_ZARAGOZA);
  const profile = await findActiveProfile(deps.db, req.profileSlug);
  if (!profile) throw new HttpError(400, INVALID_PROFILE);

  const levels: RouteLevel[] =
    profile.settings.orsProfile === 'wheelchair'
      ? ['profile', 'wheelchair-basic', 'walking']
      : ['walking'];
  const maxInclinePct = req.overrides?.maxInclinePct ?? profile.settings.maxInclinePct;

  for (const [i, level] of levels.entries()) {
    const { orsProfile, body } = buildDirectionsBody(
      profile.settings,
      req.overrides ?? {},
      req.from,
      req.to,
      level,
    );
    try {
      const geojson = await deps.ors.directions(orsProfile, body);
      return toRouteResult(geojson, {
        profileSlug: profile.slug,
        status: i === 0 ? 'ok' : 'fallback',
        maxInclinePct: i === 0 ? undefined : maxInclinePct,
      });
    } catch (err) {
      if (err instanceof OrsError && err.kind === 'no-route') continue;
      throw orsToHttpError(err);
    }
  }
  throw new HttpError(404, NO_ROUTE);
}
