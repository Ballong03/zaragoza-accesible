import { mergeShortSteps, tuteo } from './instructions.js';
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
        steps: {
          instruction: string;
          name: string;
          distance: number;
          duration: number;
          type?: number;
          way_points?: [number, number];
        }[];
      }[];
      extras?: Record<string, { summary: ExtraSummary[]; values?: [number, number, number][] }>;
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
  steps: RouteStep[];
  /** Cada tramo de escaleras: dónde empieza, cuánto mide y en qué paso está. */
  stairs: { at: [number, number]; distanceM: number; stepIndex: number }[];
  warnings: RouteWarning[];
  unknownSurfacePct: number;
  dataNotice: string;
  /** Avisos aceptados a menos de 30 m del trazado (se rellenan en routing.service). */
  nearbyReports: PublicReport[];
  /** Obras del Ayuntamiento que la ruta no ha podido esquivar sin romper el perfil (se avisa en pantalla). */
  officialWorksOnRoute: OfficialWorkOnRoute[];
}

export interface OfficialWorkOnRoute {
  /** El mismo id que en /api/official-works (zgz-…), para dejar en el mapa solo las de la ruta. */
  id: string;
  title: string;
  address: string | null;
  tramo: string | null;
}

export interface RouteStep {
  instruction: string;
  name: string;
  distanceM: number;
  durationS: number;
  /** Maniobra de ORS: 0 izquierda, 1 derecha, 4/5 ligera, 6 recto, 7/8 rotonda, 10 llegada, 11 salida… */
  type: number;
  /** Punto [lon, lat] donde empieza el paso. */
  at: [number, number];
}

/** Metros entre dos puntos [lon, lat] (aproximación equirrectangular: de sobra para tramos de calle). */
function metersBetween(a: [number, number], b: [number, number]): number {
  const rad = Math.PI / 180;
  const x = (b[0] - a[0]) * rad * Math.cos(((a[1] + b[1]) / 2) * rad);
  const y = (b[1] - a[1]) * rad;
  return Math.sqrt(x * x + y * y) * 6_371_000;
}

const WAYTYPE_STEPS = 8;
const SURFACE_UNKNOWN = 0;
/** Límite inferior (%) de cada clase de pendiente de ORS (|valor| 1..5). */
const STEEPNESS_CLASS_MIN_PCT = [0, 1, 4, 7, 10, 16];

export function toRouteResult(
  geojson: OrsGeojson,
  opts: {
    profileSlug: string;
    status: 'ok' | 'fallback';
    maxInclinePct?: number;
    /** Velocidad del perfil: si se da, el tiempo es distancia ÷ velocidad en vez del de ORS. */
    speedKmh?: number;
  },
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
  const stairsM = Math.round(sum('waytype', (v) => v === WAYTYPE_STEPS));
  if (stairsM > 0) {
    warnings.push({
      kind: 'steps',
      distanceM: stairsM,
      message: `La ruta incluye escaleras (≈ ${stairsM} m).`,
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
  const geometry: [number, number][] = feature.geometry.coordinates.map(([lon, lat]) => [lon, lat]);
  const mps = opts.speedKmh && opts.speedKmh > 0 ? opts.speedKmh / 3.6 : null;
  const rawSteps = p.segments.flatMap((s) => s.steps);
  const merged = mergeShortSteps(
    rawSteps.map((st) => ({
      instruction: tuteo(st.instruction),
      name: st.name,
      distanceM: st.distance,
      durationS: mps ? st.distance / mps : st.duration,
      type: st.type ?? 6,
      at: geometry[st.way_points?.[0] ?? 0] ?? geometry[0]!,
    })),
  );
  const steps: RouteStep[] = merged.steps;
  const stairs = (extras['waytype']?.values ?? [])
    .filter(([, , value]) => value === WAYTYPE_STEPS)
    .map(([start, end]) => {
      let m = 0;
      for (let i = start; i < end && i + 1 < geometry.length; i++)
        m += metersBetween(geometry[i]!, geometry[i + 1]!);
      const stepIndex = rawSteps.findIndex(
        (st) => st.way_points && st.way_points[0] <= start && start < st.way_points[1],
      );
      return {
        at: geometry[start]!,
        distanceM: Math.max(1, Math.round(m)),
        stepIndex: merged.indexOf[Math.max(0, stepIndex)] ?? 0,
      };
    })
    .filter((x) => x.at);
  return {
    status: opts.status,
    profile: opts.profileSlug,
    distanceM,
    durationS: mps ? distanceM / mps : (p.summary.duration ?? 0),
    geometry,
    steps,
    stairs,
    warnings,
    unknownSurfacePct: distanceM > 0 ? Math.round((unknown / distanceM) * 100) : 0,
    dataNotice: DATA_NOTICE,
    nearbyReports: [],
    officialWorksOnRoute: [],
  };
}
