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
  /** Ritmo medio del perfil en km/h (el tiempo de la ruta se calcula con él). */
  speedKmh?: number;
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
  steps: RouteStep[];
  /** Cada tramo de escaleras: dónde empieza [lon, lat], cuánto mide y en qué paso está. */
  stairs?: { at: [number, number]; distanceM: number; stepIndex: number }[];
  warnings: RouteWarning[];
  unknownSurfacePct: number;
  dataNotice: string;
  nearbyReports: PublicReport[];
  /** Obras del Ayuntamiento que la ruta no ha podido esquivar sin romper el perfil. */
  officialWorksOnRoute?: { id?: string; title: string; address: string | null; tramo: string | null }[];
}

export interface RouteStep {
  instruction: string;
  name: string;
  distanceM: number;
  durationS: number;
  /** Maniobra de ORS: 0 izquierda, 1 derecha, 2/3 cerrada, 4/5 ligera, 6 recto, 7/8 rotonda, 9 media vuelta, 10 llegada, 11 salida, 12/13 mantente. */
  type?: number;
  /** Punto [lon, lat] donde empieza el paso. */
  at?: [number, number];
}

/** Mismo rectángulo que el back (backend/src/modules/routing/zaragoza.ts). */
export const ZARAGOZA_BBOX = { minLon: -1.1, minLat: 41.45, maxLon: -0.7, maxLat: 41.8 } as const;

export function isInZaragoza({ lon, lat }: LonLat): boolean {
  const b = ZARAGOZA_BBOX;
  return lon >= b.minLon && lon <= b.maxLon && lat >= b.minLat && lat <= b.maxLat;
}
