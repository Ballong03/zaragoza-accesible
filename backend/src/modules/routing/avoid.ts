import { and, eq, gte, lte, sql } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import { geog, pointGeog } from '../../db/geo.js';
import { reports, reportTypes } from '../../db/schema.js';
import type { LonLat } from './zaragoza.js';

export interface MultiPolygon {
  type: 'MultiPolygon';
  coordinates: [number, number][][][];
}

const M_PER_DEG_LAT = 110540;
const mPerDegLon = (lat: number) => 111320 * Math.cos((lat * Math.PI) / 180);
/** Margen alrededor del rectángulo origen–destino en el que se buscan avisos (1 km). */
const MARGIN_M = 1000;

/** Círculo aproximado (anillo cerrado de `vertices + 1` puntos [lon, lat]). */
export function circlePolygon(center: LonLat, radiusM: number, vertices = 16): [number, number][] {
  const ring: [number, number][] = [];
  for (let i = 0; i < vertices; i++) {
    const a = (2 * Math.PI * i) / vertices;
    ring.push([
      center.lon + (radiusM * Math.cos(a)) / mPerDegLon(center.lat),
      center.lat + (radiusM * Math.sin(a)) / M_PER_DEG_LAT,
    ]);
  }
  ring.push(ring[0]!);
  return ring;
}

/**
 * Zonas a evitar: avisos aceptados de tipos que bloquean el paso, cerca del trayecto.
 * Se excluyen los que contienen el origen o el destino (la persona está ahí: no hay forma de evitarlos).
 */
export interface AvoidedReport {
  id: string;
  lon: number;
  lat: number;
  radiusM: number;
}

export async function findReportsToAvoid(
  db: Db,
  from: LonLat,
  to: LonLat,
): Promise<AvoidedReport[]> {
  const midLat = (from.lat + to.lat) / 2;
  const dLon = MARGIN_M / mPerDegLon(midLat);
  const dLat = MARGIN_M / M_PER_DEG_LAT;
  const lon = sql`ST_X(${reports.location})`;
  const lat = sql`ST_Y(${reports.location})`;

  const rows = await db
    .select({
      id: reports.id,
      lon: sql<number>`ST_X(${reports.location})`.mapWith(Number),
      lat: sql<number>`ST_Y(${reports.location})`.mapWith(Number),
      radiusM: reportTypes.radiusM,
    })
    .from(reports)
    .innerJoin(reportTypes, eq(reportTypes.id, reports.typeId))
    .where(
      and(
        eq(reports.status, 'aceptado'),
        eq(reportTypes.blocksPath, true),
        gte(lon, Math.min(from.lon, to.lon) - dLon),
        lte(lon, Math.max(from.lon, to.lon) + dLon),
        gte(lat, Math.min(from.lat, to.lat) - dLat),
        lte(lat, Math.max(from.lat, to.lat) + dLat),
        sql`NOT ST_DWithin(${geog(reports.location)}, ${pointGeog(from.lon, from.lat)}, ${reportTypes.radiusM})`,
        sql`NOT ST_DWithin(${geog(reports.location)}, ${pointGeog(to.lon, to.lat)}, ${reportTypes.radiusM})`,
      ),
    );
  return rows;
}

export function toMultiPolygon(
  rows: { lon: number; lat: number; radiusM: number }[],
): MultiPolygon | null {
  if (!rows.length) return null;
  return {
    type: 'MultiPolygon',
    coordinates: rows.map((r) => [circlePolygon({ lon: r.lon, lat: r.lat }, r.radiusM)]),
  };
}

export async function buildAvoidPolygons(
  db: Db,
  from: LonLat,
  to: LonLat,
): Promise<MultiPolygon | null> {
  return toMultiPolygon(await findReportsToAvoid(db, from, to));
}
