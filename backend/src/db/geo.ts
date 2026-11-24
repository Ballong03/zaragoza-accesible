import { sql, type SQL } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';

// Los puntos se guardan como geometry(point) en lon/lat WGS84 sin SRID en la columna (drizzle inserta WKT sin SRID).
// Toda consulta espacial pasa por estos helpers, que fijan el SRID 4326 y trabajan en metros con geography.

/** La columna como geography (metros). */
export const geog = (col: AnyPgColumn): SQL => sql`ST_SetSRID(${col}, 4326)::geography`;

/** Un punto lon/lat como geography. */
export const pointGeog = (lon: number, lat: number): SQL =>
  sql`ST_SetSRID(ST_MakePoint(${lon}, ${lat}), 4326)::geography`;
