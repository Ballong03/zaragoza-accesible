import type { DirectionsBody, OrsProfile } from './route-params.js';
import type { OrsGeojson } from './route-analysis.js';
import { ZARAGOZA_BBOX, ZARAGOZA_CENTER, type LonLat } from './zaragoza.js';

export type OrsErrorKind = 'no-route' | 'rate-limited' | 'unavailable';

export class OrsError extends Error {
  constructor(
    public kind: OrsErrorKind,
    message: string,
    /** Código de ORS cuando lo hay: 2009 = sin ruta (p. ej. punto en un trozo aislado), 2010 = sin punto cercano. */
    public code?: number,
  ) {
    super(message);
  }
}

export interface Place {
  label: string;
  lon: number;
  lat: number;
}

export interface OrsClient {
  directions(orsProfile: OrsProfile, body: DirectionsBody | object): Promise<OrsGeojson>;
  autocomplete(text: string): Promise<Place[]>;
  reverse(p: LonLat): Promise<string | null>;
}

interface PeliasResponse {
  features?: { geometry: { coordinates: [number, number] }; properties: { label?: string } }[];
}

/** Códigos de ORS que significan "no hay ruta entre esos puntos". */
const NO_ROUTE_CODES = new Set([2009, 2010]);

export function createOrsClient({
  baseUrl,
  apiKey,
  fetchFn = fetch,
  timeoutMs = 10_000,
}: {
  baseUrl: string;
  apiKey: string;
  fetchFn?: typeof fetch;
  timeoutMs?: number;
}): OrsClient {
  async function call<T>(url: string, init: RequestInit = {}): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new Error('timeout')), timeoutMs);
    let res: Response;
    try {
      res = await fetchFn(url, {
        ...init,
        headers: {
          ...init.headers,
          Authorization: apiKey,
          Accept: 'application/geo+json, application/json',
        },
        signal: controller.signal,
      });
    } catch {
      throw new OrsError('unavailable', 'ORS no responde');
    } finally {
      clearTimeout(timer);
    }
    const data = (await res.json().catch(() => null)) as (T & { error?: { code?: number } }) | null;
    if (res.ok && data) return data;
    if (res.status === 429) throw new OrsError('rate-limited', 'Cuota de ORS superada');
    if (res.status === 404 && data?.error?.code && NO_ROUTE_CODES.has(data.error.code)) {
      // Diagnóstico: qué perfil y qué código (2009 sin ruta, 2010 sin punto cercano). Sin coordenadas ni
      // mensaje de ORS, que llevaría la ubicación de la persona.
      const profile = /\/directions\/([a-z-]+)\//.exec(url)?.[1] ?? '?';
      console.warn(`ORS sin ruta (${profile}): código ${data.error.code}`);
      throw new OrsError('no-route', 'Sin ruta', data.error.code);
    }
    throw new OrsError('unavailable', `ORS respondió ${res.status}`);
  }

  const peliasUrl = (path: string, params: Record<string, string | number>) => {
    const u = new URL(`${baseUrl}/pelias/v1/${path}`);
    for (const [k, v] of Object.entries(params)) u.searchParams.set(k, String(v));
    return u.toString();
  };

  return {
    directions: (orsProfile, body) =>
      call<OrsGeojson>(`${baseUrl}/openrouteservice/v2/directions/${orsProfile}/geojson`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }),

    async autocomplete(text) {
      const data = await call<PeliasResponse>(
        peliasUrl('autocomplete', {
          text,
          'focus.point.lon': ZARAGOZA_CENTER.lon,
          'focus.point.lat': ZARAGOZA_CENTER.lat,
          'boundary.rect.min_lon': ZARAGOZA_BBOX.minLon,
          'boundary.rect.min_lat': ZARAGOZA_BBOX.minLat,
          'boundary.rect.max_lon': ZARAGOZA_BBOX.maxLon,
          'boundary.rect.max_lat': ZARAGOZA_BBOX.maxLat,
          // Se piden más de las que se enseñan: luego se quitan las repetidas.
          size: 10,
          lang: 'es',
        }),
      );
      return (data.features ?? []).map((f) => ({
        label: f.properties.label ?? '',
        lon: f.geometry.coordinates[0],
        lat: f.geometry.coordinates[1],
      }));
    },

    async reverse({ lon, lat }) {
      const data = await call<PeliasResponse>(
        peliasUrl('reverse', { 'point.lon': lon, 'point.lat': lat, size: 1, lang: 'es' }),
      );
      return data.features?.[0]?.properties.label ?? null;
    },
  };
}
