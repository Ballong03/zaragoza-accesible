import { and, eq, notInArray, sql } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import { geog } from '../../db/geo.js';
import { reports } from '../../db/schema.js';
import { selectReports, toPublicReport, type PublicReport } from '../reports/reports.service.js';
import { findReportsToAvoid, toMultiPolygon } from './avoid.js';
import { capZones, findOfficialWorkZones, officialWorksNearRoute } from './official-avoid.js';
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
  const avoided = await findReportsToAvoid(deps.db, req.from, req.to);
  const officialZones = capZones(
    avoided,
    await findOfficialWorkZones(deps.db, req.from, req.to),
    req.from,
    req.to,
  );
  const avoid = toMultiPolygon([...avoided, ...officialZones]);
  // Primero se respeta el perfil: en cada nivel se prueba esquivando las obras oficiales y, si no hay
  // ruta, el mismo nivel esquivando solo los avisos de vecinos (y avisando de la obra en pantalla).
  const attempts = officialZones.length ? [true, false] : [false];

  let isolated = false;
  for (const [i, level] of levels.entries()) {
    for (const withOfficial of attempts) {
      const { orsProfile, body } = buildDirectionsBody(
        profile.settings,
        req.overrides ?? {},
        req.from,
        req.to,
        level,
        withOfficial || !officialZones.length ? avoid : toMultiPolygon(avoided),
      );
      try {
        const geojson = await deps.ors.directions(orsProfile, body);
        const result = toRouteResult(geojson, {
          profileSlug: profile.slug,
          speedKmh: profile.settings.speedKmh,
          status: i === 0 ? 'ok' : 'fallback',
          maxInclinePct: i === 0 ? undefined : maxInclinePct,
        });
        if (i > 0) {
          // Una alternativa siempre explica qué no se ha podido garantizar (spec §7.1).
          const kerbCm = Math.round(
            (req.overrides?.maxKerbM ?? profile.settings.maxKerbM ?? 0) * 100,
          );
          const message =
            level === 'wheelchair-basic'
              ? `Esta ruta evita escaleras, pero no garantiza bordillos de ${kerbCm} cm como máximo ni pendientes del ${maxInclinePct} % como máximo.`
              : 'Es una ruta a pie normal: puede tener escalones, bordillos altos o cuestas.';
          result.warnings.unshift({ kind: 'limits', distanceM: 0, message });
        }
        result.nearbyReports = await reportsNearRoute(
          deps.db,
          result.geometry,
          avoided.map((a) => a.id),
        );
        // Se avisa de toda obra que la ruta atraviese y que no se haya podido esquivar: las del intento sin
        // obras y también las que no llegaron a enviarse (recortadas por el límite o con el origen dentro).
        result.officialWorksOnRoute = await officialWorksNearRoute(
          deps.db,
          result.geometry,
          withOfficial ? [...new Set(officialZones.map((z) => z.workId))] : [],
        );
        return result;
      } catch (err) {
        if (err instanceof OrsError && err.kind === 'no-route') {
          if (i === 0 && err.code === ISOLATED_CODE) isolated = true;
          continue;
        }
        // Si ORS rechaza la petición con las obras (demasiado grande, geometría rara…), se prueba sin ellas.
        // Un 429 no: reintentar solo gastaría más cuota.
        if (withOfficial && err instanceof OrsError && err.kind !== 'rate-limited') {
          console.warn(
            `ORS rechazó la ruta con obras oficiales (${err.kind}); se prueba sin ellas.`,
          );
          continue;
        }
        throw orsToHttpError(err);
      }
    }
    // El perfil falló porque un extremo cae en un trozo suelto del mapa de sillas (p. ej. el recinto de una
    // fuente en mitad de una plaza): antes de renunciar al perfil, se acerca ese extremo a la calle.
    if (i === 0 && isolated) {
      const moved = await routeFromNearbyPoints(deps, profile, req, avoid);
      if (moved) {
        moved.result.nearbyReports = await reportsNearRoute(
          deps.db,
          moved.result.geometry,
          avoided.map((a) => a.id),
        );
        // Se ha pedido esquivando todo (avisos y obras): las obras enviadas ya no se listan como atravesadas.
        moved.result.officialWorksOnRoute = await officialWorksNearRoute(
          deps.db,
          moved.result.geometry,
          [...new Set(officialZones.map((z) => z.workId))],
        );
        return moved.result;
      }
    }
  }

  // Último recurso: si los avisos impiden toda ruta (p. ej. obras en la única entrada), se da la ruta
  // sin esquivarlos, avisando y listando los avisos que quedan junto a ella (spec §7.1).
  if (avoid) {
    const level: RouteLevel =
      profile.settings.orsProfile === 'wheelchair' ? 'wheelchair-basic' : 'walking';
    const { orsProfile, body } = buildDirectionsBody(
      profile.settings,
      req.overrides ?? {},
      req.from,
      req.to,
      level,
    );
    try {
      const geojson = await deps.ors.directions(orsProfile, body);
      const result = toRouteResult(geojson, {
        profileSlug: profile.slug,
        speedKmh: profile.settings.speedKmh,
        status: 'fallback',
        maxInclinePct,
      });
      result.warnings.unshift({
        kind: 'limits',
        distanceM: 0,
        message:
          'No hay forma de evitar todos los avisos: esta ruta pasa junto a un problema avisado. Revisa los avisos de tu ruta.',
      });
      result.nearbyReports = await reportsNearRoute(deps.db, result.geometry, []);
      result.officialWorksOnRoute = await officialWorksNearRoute(deps.db, result.geometry);
      return result;
    } catch (err) {
      if (!(err instanceof OrsError && err.kind === 'no-route')) throw orsToHttpError(err);
    }
  }
  throw new HttpError(404, NO_ROUTE);
}

const ISOLATED_CODE = 2009;
/** Cuánto se acerca un extremo a la calle, siguiendo el camino a pie. */
const NUDGE_M = 40;
/** A partir de esta distancia se avisa de que la ruta no empieza o termina en el punto exacto. */
const NUDGE_NOTICE_M = 25;

/**
 * Reintenta el perfil con el destino, el origen o ambos acercados unos metros a la calle por el camino a
 * pie (que sí conecta). Devuelve la ruta accesible o null si así tampoco hay ruta.
 */
async function routeFromNearbyPoints(
  deps: { db: Db; ors: OrsClient },
  profile: { slug: string; settings: Parameters<typeof buildDirectionsBody>[0] },
  req: { from: LonLat; to: LonLat; overrides?: MobilityOverrides },
  avoid: ReturnType<typeof toMultiPolygon>,
): Promise<{ result: RouteResult } | null> {
  const overrides = req.overrides ?? {};
  let walkLine: [number, number][];
  try {
    const walking = await deps.ors.directions(
      'foot-walking',
      buildDirectionsBody(profile.settings, overrides, req.from, req.to, 'walking', avoid).body,
    );
    walkLine = walking.features[0]?.geometry.coordinates ?? [];
  } catch (err) {
    if (err instanceof OrsError && err.kind === 'no-route') return null;
    throw orsToHttpError(err);
  }
  if (walkLine.length < 2) return null;
  const nearFrom = pointAlong(walkLine, NUDGE_M);
  const nearTo = pointAlong([...walkLine].reverse(), NUDGE_M);
  const tries: [LonLat, LonLat][] = [
    [req.from, nearTo],
    [nearFrom, req.to],
    [nearFrom, nearTo],
  ];
  for (const [from, to] of tries) {
    const { orsProfile, body } = buildDirectionsBody(
      profile.settings,
      overrides,
      from,
      to,
      'profile',
      avoid,
    );
    try {
      const geojson = await deps.ors.directions(orsProfile, body);
      const result = toRouteResult(geojson, {
        profileSlug: profile.slug,
        speedKmh: profile.settings.speedKmh,
        status: 'ok',
      });
      const startM = Math.round(distanceM(req.from, from));
      const endM = Math.round(distanceM(req.to, to));
      const notes: string[] = [];
      if (startM > NUDGE_NOTICE_M)
        notes.push(
          `La ruta accesible empieza a ${startM} m del punto que elegiste, en el camino sin escalones más cercano.`,
        );
      if (endM > NUDGE_NOTICE_M)
        notes.push(
          `La ruta accesible termina a ${endM} m del punto que elegiste, en el camino sin escalones más cercano.`,
        );
      result.warnings.unshift(
        ...notes.map((message) => ({ kind: 'limits' as const, distanceM: 0, message })),
      );
      return { result };
    } catch (err) {
      if (err instanceof OrsError && err.kind === 'no-route') continue;
      throw orsToHttpError(err);
    }
  }
  return null;
}

/** Punto a `meters` metros del inicio de la línea, recorriéndola. */
export function pointAlong(line: [number, number][], meters: number): LonLat {
  let left = meters;
  for (let k = 1; k < line.length; k++) {
    const a = { lon: line[k - 1]![0], lat: line[k - 1]![1] };
    const b = { lon: line[k]![0], lat: line[k]![1] };
    const seg = distanceM(a, b);
    if (seg >= left && seg > 0) {
      const t = left / seg;
      return { lon: a.lon + (b.lon - a.lon) * t, lat: a.lat + (b.lat - a.lat) * t };
    }
    left -= seg;
  }
  const last = line[line.length - 1]!;
  return { lon: last[0], lat: last[1] };
}

/** Distancia aproximada en metros entre dos puntos (suficiente a escala de ciudad). */
function distanceM(a: LonLat, b: LonLat): number {
  const R = 6_371_000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon) * Math.cos(toRad((a.lat + b.lat) / 2));
  return R * Math.sqrt(dLat * dLat + dLon * dLon);
}

const NEAR_ROUTE_M = 30;

/** Avisos aceptados a menos de 30 m del trazado, salvo los que ya se han esquivado. */
async function reportsNearRoute(
  db: Db,
  line: [number, number][],
  avoidedIds: string[],
): Promise<PublicReport[]> {
  if (line.length < 2) return [];
  const geojson = JSON.stringify({ type: 'LineString', coordinates: line });
  const rows = await selectReports(
    db,
    and(
      eq(reports.status, 'aceptado'),
      avoidedIds.length ? notInArray(reports.id, avoidedIds) : undefined,
      sql`ST_DWithin(${geog(reports.location)}, ST_SetSRID(ST_GeomFromGeoJSON(${geojson}), 4326)::geography, ${NEAR_ROUTE_M})`,
    ),
  );
  return rows.map(toPublicReport);
}
