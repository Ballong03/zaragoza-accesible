export interface LonLat {
  lon: number;
  lat: number;
}

/** Rectángulo que cubre el término municipal de Zaragoza. */
export const ZARAGOZA_BBOX = { minLon: -1.1, minLat: 41.45, maxLon: -0.7, maxLat: 41.8 } as const;
export const ZARAGOZA_CENTER: LonLat = { lon: -0.8773, lat: 41.6561 };

export function isInZaragoza({ lon, lat }: LonLat): boolean {
  const b = ZARAGOZA_BBOX;
  return lon >= b.minLon && lon <= b.maxLon && lat >= b.minLat && lat <= b.maxLat;
}
