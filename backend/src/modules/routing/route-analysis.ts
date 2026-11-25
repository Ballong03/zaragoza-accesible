export const DATA_NOTICE =
  'Ruta calculada con datos de OpenStreetMap y avisos de la comunidad. Algunos tramos pueden no tener información de accesibilidad completa.';

interface ExtraSummary {
  value: number;
  distance: number;
  amount: number;
}

/** Parte de la respuesta GeoJSON de ORS que usamos. */
export interface OrsGeojson {
  features: {
    geometry: { coordinates: [number, number][] };
    properties: {
      summary: { distance?: number; duration?: number };
      segments: {
        steps: { instruction: string; name: string; distance: number; duration: number }[];
      }[];
      extras?: Record<string, { summary: ExtraSummary[] }>;
    };
  }[];
}

export interface RouteWarning {
  kind: 'steps' | 'steep' | 'limits';
  message: string;
  distanceM: number;
}

import type { PublicReport } from '../reports/reports.service.js';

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
  /** Avisos aceptados a menos de 30 m del trazado (se rellenan en routing.service). */
  nearbyReports: PublicReport[];
  /** Obras del Ayuntamiento que la ruta no ha podido esquivar sin romper el perfil (se avisa en pantalla). */
  officialWorksOnRoute: { title: string; address: string | null; tramo: string | null }[];
}

const WAYTYPE_STEPS = 8;
const SURFACE_UNKNOWN = 0;
/** Límite inferior (%) de cada clase de pendiente de ORS (|valor| 1..5). */
const STEEPNESS_CLASS_MIN_PCT = [0, 1, 4, 7, 10, 16];

export function toRouteResult(
  geojson: OrsGeojson,
  opts: { profileSlug: string; status: 'ok' | 'fallback'; maxInclinePct?: number },
): RouteResult {
  const feature = geojson.features[0];
  if (!feature) throw new Error('Respuesta de ORS sin ruta');
  const { properties: p } = feature;
  const distanceM = p.summary.distance ?? 0;
  const extras = p.extras ?? {};
  const sum = (key: string, match: (value: number) => boolean) =>
    (extras[key]?.summary ?? [])
      .filter((s) => match(s.value))
      .reduce((total, s) => total + s.distance, 0);

  const warnings: RouteWarning[] = [];
  const stairs = Math.round(sum('waytype', (v) => v === WAYTYPE_STEPS));
  if (stairs > 0) {
    warnings.push({
      kind: 'steps',
      distanceM: stairs,
      message: `La ruta incluye escaleras (≈ ${stairs} m).`,
    });
  }
  if (opts.maxInclinePct !== undefined) {
    const limit = opts.maxInclinePct;
    const steep = Math.round(
      sum('steepness', (v) => (STEEPNESS_CLASS_MIN_PCT[Math.abs(v)] ?? 0) > limit),
    );
    if (steep > 0) {
      warnings.push({
        kind: 'steep',
        distanceM: steep,
        message: `La ruta tiene tramos con más pendiente de la que indicaste (≈ ${steep} m).`,
      });
    }
  }

  const unknown = sum('surface', (v) => v === SURFACE_UNKNOWN);
  return {
    status: opts.status,
    profile: opts.profileSlug,
    distanceM,
    durationS: p.summary.duration ?? 0,
    geometry: feature.geometry.coordinates.map(([lon, lat]) => [lon, lat]),
    steps: p.segments.flatMap((s) =>
      s.steps.map((st) => ({
        instruction: st.instruction,
        name: st.name,
        distanceM: st.distance,
        durationS: st.duration,
      })),
    ),
    warnings,
    unknownSurfacePct: distanceM > 0 ? Math.round((unknown / distanceM) * 100) : 0,
    dataNotice: DATA_NOTICE,
    nearbyReports: [],
    officialWorksOnRoute: [],
  };
}
