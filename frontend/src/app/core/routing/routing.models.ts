// Contrato del API de rutas (ver backend/src/modules/routing).
import type { PublicReport } from '../reports/reports.models';

export interface LonLat {
  lon: number;
  lat: number;
}

export interface Place extends LonLat {
  label: string;
}

export interface ProfileSettings {
  orsProfile: 'wheelchair' | 'foot-walking';
  maxInclinePct?: number;
  maxKerbM?: number;
  preference?: 'recommended' | 'shortest';
}

export interface PublicProfile {
  slug: string;
  name: string;
  icon: string;
  description: string;
  settings: ProfileSettings;
}

export interface MobilityOverrides {
  maxInclinePct?: number;
  maxKerbM?: number;
}

export interface MobilitySettings {
  profile: string | null;
  overrides: MobilityOverrides;
}

export interface RouteRequest {
  from: LonLat;
  to: LonLat;
  profile: string;
  overrides?: MobilityOverrides;
}

export interface RouteWarning {
  kind: 'steps' | 'steep' | 'limits';
  message: string;
  distanceM: number;
}

export interface RouteResult {
  status: 'ok' | 'fallback';
  profile: string;
  distanceM: number;
  durationS: number;
  geometry: [number, number][];
  steps: { instruction: string; name: string; distanceM: number; durationS: number }[];
  warnings: RouteWarning[];
  unknownSurfacePct: number;
  dataNotice: string;
  nearbyReports: PublicReport[];
  /** Obras del Ayuntamiento que la ruta no ha podido esquivar sin romper el perfil. */
  officialWorksOnRoute?: { title: string; address: string | null; tramo: string | null }[];
}

/** Mismo rectángulo que el back (backend/src/modules/routing/zaragoza.ts). */
export const ZARAGOZA_BBOX = { minLon: -1.1, minLat: 41.45, maxLon: -0.7, maxLat: 41.8 } as const;

export function isInZaragoza({ lon, lat }: LonLat): boolean {
  const b = ZARAGOZA_BBOX;
  return lon >= b.minLon && lon <= b.maxLon && lat >= b.minLat && lat <= b.maxLat;
}
