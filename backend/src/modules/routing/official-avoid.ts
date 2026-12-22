import type { OfficialWorkOnRoute } from './route-analysis.js';
import { and, notInArray, sql } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import { officialFeatures } from '../../db/schema.js';
import { activeWorks } from '../official/visibility.js';
import type { AvoidedReport } from './avoid.js';
import type { LonLat } from './zaragoza.js';

/** Radio de cada zona a esquivar de una obra oficial (el del tipo «obras» de los avisos). */
export const WORK_RADIUS_M = 25;
/** Máximo de círculos que se envían a ORS (avisos de usuarios + obras). */
export const MAX_ZONES = 150;
const MARGIN_M = 1000;
const M_PER_DEG_LAT = 110540;
const mPerDegLon = (lat: number) => 111320 * Math.cos((lat * Math.PI) / 180);

export interface OfficialWorkZone {
  workId: number;
  lon: number;
  lat: number;
  radiusM: number;
}

/** Distancia aproximada en metros (proyección local; basta a escala de ciudad). */
function metres(a: LonLat, b: LonLat): number {
  const dx = (a.lon - b.lon) * mPerDegLon((a.lat + b.lat) / 2);
  const dy = (a.lat - b.lat) * M_PER_DEG_LAT;
  return Math.hypot(dx, dy);
}

/** Puntos cada `stepM` metros a lo largo de la línea, incluidos sus extremos. */
export function sampleLine(coords: [number, number][], stepM: number): LonLat[] {
  const pts: LonLat[] = [];
  if (!coords.length) return pts;
  pts.push({ lon: coords[0]![0], lat: coords[0]![1] });
  let carry = 0; // metros recorridos desde el último punto añadido
  for (let i = 1; i < coords.length; i++) {
    const a = { lon: coords[i - 1]![0], lat: coords[i - 1]![1] };
    const b = { lon: coords[i]![0], lat: coords[i]![1] };
    const len = metres(a, b);
    let d = stepM - carry;
    while (d <= len + 1e-6) {
      const t = len === 0 ? 0 : d / len;
      pts.push({ lon: a.lon + (b.lon - a.lon) * t, lat: a.lat + (b.lat - a.lat) * t });
      d += stepM;
    }
    carry = len - (d - stepM);
  }
  const last = coords.at(-1)!;
  const end = { lon: last[0], lat: last[1] };
  if (metres(pts.at(-1)!, end) > 1) pts.push(end);
  return pts;
}

/**
 * Zonas de 25 m de las obras oficiales activas cerca del trayecto (recuadro origen–destino con 1 km de margen).
 * Con tramo, un círculo cada 25 m a lo largo de la calle. Se quitan solo los círculos que contienen el origen
 * o el destino: si la persona sale de una calle cortada, se sigue esquivando el resto.
 */
export async function findOfficialWorkZones(
  db: Db,
  from: LonLat,
  to: LonLat,
): Promise<OfficialWorkZone[]> {
  const midLat = (from.lat + to.lat) / 2;
  const dLon = MARGIN_M / mPerDegLon(midLat);
  const dLat = MARGIN_M / M_PER_DEG_LAT;
  // El recuadro se compara con la forma de la obra (su tramo si lo tiene), no solo con su punto:
  // una calle cortada larga puede tener el punto lejos y cruzar el trayecto.
  const box = sql`ST_MakeEnvelope(${Math.min(from.lon, to.lon) - dLon}, ${Math.min(from.lat, to.lat) - dLat}, ${Math.max(from.lon, to.lon) + dLon}, ${Math.max(from.lat, to.lat) + dLat}, 4326)`;
  const rows = await db
    .select({
      id: officialFeatures.id,
      lon: sql<number>`ST_X(${officialFeatures.location})`.mapWith(Number),
      lat: sql<number>`ST_Y(${officialFeatures.location})`.mapWith(Number),
      line: officialFeatures.line,
    })
    .from(officialFeatures)
    .where(and(activeWorks(), sql`ST_Intersects(${box}, ${workShape()})`))
    .orderBy(officialFeatures.id);

  const zones: OfficialWorkZone[] = [];
  for (const r of rows) {
    const line = r.line as { coordinates?: [number, number][] } | null;
    const points =
      line?.coordinates && line.coordinates.length >= 2
        ? sampleLine(line.coordinates, WORK_RADIUS_M)
        : [{ lon: r.lon, lat: r.lat }];
    for (const p of points) {
      if (metres(p, from) <= WORK_RADIUS_M || metres(p, to) <= WORK_RADIUS_M) continue;
      zones.push({ workId: r.id, lon: p.lon, lat: p.lat, radiusM: WORK_RADIUS_M });
    }
  }
  return zones;
}

/** La forma de la obra en SRID 4326: su tramo si lo tiene, si no su punto. */
const workShape = () =>
  sql`ST_SetSRID(CASE WHEN ${officialFeatures.line} IS NOT NULL THEN ST_GeomFromGeoJSON(${officialFeatures.line}::text) ELSE ${officialFeatures.location} END, 4326)`;

/** Distancia (m) de un punto al segmento origen–destino. */
function distanceToSegment(p: LonLat, a: LonLat, b: LonLat): number {
  const k = mPerDegLon((a.lat + b.lat) / 2);
  const ax = a.lon * k,
    ay = a.lat * M_PER_DEG_LAT;
  const bx = b.lon * k,
    by = b.lat * M_PER_DEG_LAT;
  const px = p.lon * k,
    py = p.lat * M_PER_DEG_LAT;
  const dx = bx - ax,
    dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/**
 * Limita el total de círculos. Los avisos de usuarios se conservan siempre; de las obras oficiales
 * se quedan las más cercanas a la recta origen–destino.
 */
export function capZones(
  user: AvoidedReport[],
  official: OfficialWorkZone[],
  from: LonLat,
  to: LonLat,
  max = MAX_ZONES,
): OfficialWorkZone[] {
  const room = Math.max(0, max - user.length);
  if (official.length <= room) return official;
  return [...official]
    .map((z) => ({ z, d: distanceToSegment(z, from, to) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, room)
    .map((x) => x.z);
}

/**
 * Obras oficiales activas por las que pasa el trazado: alguna de sus zonas (punto o tramo) a 25 m o menos.
 * Es lo que se avisa en pantalla cuando no se han podido esquivar.
 */
export async function officialWorksNearRoute(
  db: Db,
  line: [number, number][],
  /** Obras cuyas zonas sí se enviaron a ORS (la ruta ya las respeta): no se avisan. */
  avoidedWorkIds: number[] = [],
): Promise<OfficialWorkOnRoute[]> {
  if (line.length < 2) return [];
  const route = sql`ST_SetSRID(ST_GeomFromGeoJSON(${JSON.stringify({ type: 'LineString', coordinates: line })}), 4326)::geography`;
  const shape = sql`${workShape()}::geography`;
  const rows = await db
    .select({
      sourceId: officialFeatures.sourceId,
      title: officialFeatures.title,
      address: officialFeatures.address,
      tramo: sql<string | null>`${officialFeatures.properties}->>'tramo'`,
    })
    .from(officialFeatures)
    .where(
      and(
        activeWorks(),
        avoidedWorkIds.length ? notInArray(officialFeatures.id, avoidedWorkIds) : undefined,
        sql`ST_DWithin(${shape}, ${route}, ${WORK_RADIUS_M})`,
      ),
    )
    .orderBy(officialFeatures.id);
  return rows.map(({ sourceId, ...w }) => ({ id: `zgz-${sourceId}`, ...w }));
}
