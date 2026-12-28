import { isInZaragoza } from '../routing/zaragoza.js';
import { plainText } from './plain-text.js';
import { readable, streetAndNumber, worksAddress } from './readable.js';

export type LayerSlug = 'obras' | 'aparcamiento-pmr' | 'aseos';
export const LAYER_SLUGS: LayerSlug[] = ['obras', 'aparcamiento-pmr', 'aseos'];

export interface NormalizedFeature {
  sourceId: string;
  lon: number;
  lat: number;
  title: string;
  address: string | null;
  properties: Record<string, string | number | null>;
  line: { type: 'LineString'; coordinates: [number, number][] } | null;
  sourceUpdatedAt: string | null;
}

export interface Source {
  slug: LayerSlug;
  name: string;
  url: string;
  /** Descarga y normaliza todos los elementos válidos. Lanza SourceError si la fuente falla. */
  fetchAll(fetchFn: typeof fetch, opts?: { today?: string }): Promise<NormalizedFeature[]>;
}

export class SourceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SourceError';
  }
}

const BASE = 'https://www.zaragoza.es/sede/servicio';
const PAGE = 500;
const MAX_PAGES = 20;
const OBSERVATIONS_MAX = 400;
const TIMEOUT_MS = 30_000;

const todayInMadrid = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });
const day = (v: unknown) =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null;
const text = (v: unknown) =>
  typeof v === 'string' ? plainText(v) : typeof v === 'number' ? String(v) : '';
const orNull = (s: string) => s || null;
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

async function getJson(fetchFn: typeof fetch, url: string): Promise<unknown> {
  let res: Response;
  try {
    res = await fetchFn(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    throw new SourceError(`La fuente no respondió (${(err as Error).message}).`);
  }
  if (res.status !== 200) throw new SourceError(`La fuente no respondió (HTTP ${res.status}).`);
  try {
    return await res.json();
  } catch {
    throw new SourceError('La fuente devolvió datos no válidos.');
  }
}

function withParams(url: string, params: Record<string, string | number>): string {
  const u = new URL(url);
  u.searchParams.set('srsname', 'wgs84');
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, String(v));
  return u.toString();
}

/** Recorre las páginas (rows=500, start=0,500,…) hasta totalCount. */
async function fetchPaged(fetchFn: typeof fetch, url: string): Promise<unknown[]> {
  const all: unknown[] = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const body = (await getJson(fetchFn, withParams(url, { rows: PAGE, start: page * PAGE }))) as {
      totalCount?: unknown;
      result?: unknown;
    };
    if (!body || !Array.isArray(body.result))
      throw new SourceError('La fuente devolvió datos no válidos.');
    all.push(...body.result);
    const total = typeof body.totalCount === 'number' ? body.totalCount : 0;
    if (body.result.length === 0 || (page + 1) * PAGE >= total) break;
  }
  return all;
}

function point(geometry: unknown): { lon: number; lat: number } | null {
  const g = geometry as { type?: string; coordinates?: unknown } | undefined;
  if (g?.type !== 'Point' || !Array.isArray(g.coordinates)) return null;
  const [lon, lat] = g.coordinates as unknown[];
  if (
    typeof lon !== 'number' ||
    typeof lat !== 'number' ||
    !Number.isFinite(lon) ||
    !Number.isFinite(lat)
  )
    return null;
  return isInZaragoza({ lon, lat }) ? { lon, lat } : null;
}

function lineString(v: unknown): NormalizedFeature['line'] {
  const g = v as { type?: string; coordinates?: unknown } | undefined;
  if (g?.type !== 'LineString' || !Array.isArray(g.coordinates)) return null;
  const coords = g.coordinates.filter(
    (c): c is [number, number] =>
      Array.isArray(c) && typeof c[0] === 'number' && typeof c[1] === 'number',
  );
  return coords.length >= 2 ? { type: 'LineString', coordinates: coords } : null;
}

type Row = Record<string, unknown>;
const compact = (fs: (NormalizedFeature | null)[]) =>
  fs.filter((f): f is NormalizedFeature => f !== null);

const obras: Source = {
  slug: 'obras',
  name: 'Obras y cortes',
  url: `${BASE}/via-publica/incidencia.json`,
  async fetchAll(fetchFn, opts = {}) {
    const today = opts.today ?? todayInMadrid();
    const rows = (await fetchPaged(fetchFn, this.url)) as Row[];
    return compact(
      rows.map((r) => {
        const p = point(r['geometry']);
        const fin = day(r['fin']);
        if (!p || r['id'] === undefined || (fin && fin < today)) return null;
        return {
          sourceId: String(r['id']),
          ...p,
          title: readable(text(r['title'])) || 'Obra o corte',
          address: orNull(
            text(r['title'])
              ? worksAddress(text(r['title']), text(r['calle']))
              : readable(text(r['calle'])),
          ),
          properties: {
            tipo: orNull(text((r['tipo'] as Row | undefined)?.['title'])),
            tramo: orNull(text(r['tramo'])),
            motivo: orNull(text(r['motivo'])),
            inicio: day(r['inicio']),
            fin,
            observaciones: orNull(clip(text(r['observaciones']), OBSERVATIONS_MAX)),
          },
          line: lineString(r['line']),
          sourceUpdatedAt: typeof r['lastUpdated'] === 'string' ? r['lastUpdated'] : null,
        };
      }),
    );
  },
};

const aparcamiento: Source = {
  slug: 'aparcamiento-pmr',
  name: 'Aparcamiento PMR',
  url: `${BASE}/urbanismo-infraestructuras/equipamiento/aparcamiento-personas-discapacidad.json`,
  async fetchAll(fetchFn) {
    const rows = (await fetchPaged(fetchFn, this.url)) as Row[];
    return compact(
      rows.map((r) => {
        const p = point(r['geometry']);
        if (!p || r['id'] === undefined) return null;
        const address = streetAndNumber(text(r['calle_1']), text(r['num_calle1']));
        const plazas = typeof r['plazas'] === 'number' ? r['plazas'] : Number(r['plazas']) || null;
        return {
          sourceId: String(r['id']),
          ...p,
          title: address ? `Plaza PMR · ${address}` : 'Plaza PMR',
          address: orNull(address),
          properties: {
            plazas,
            horario: orNull(text(r['horario'])),
            tipoReserva: orNull(text(r['tipo_reserva'])),
          },
          line: null,
          sourceUpdatedAt: null,
        };
      }),
    );
  },
};

const aseos: Source = {
  slug: 'aseos',
  name: 'Aseos públicos',
  url: `${BASE}/equipamiento/category/1040.json`,
  async fetchAll(fetchFn) {
    const body = (await getJson(fetchFn, withParams(this.url, {}))) as { equipamiento?: unknown };
    if (!body || !Array.isArray(body.equipamiento))
      throw new SourceError('La fuente devolvió datos no válidos.');
    return compact(
      (body.equipamiento as Row[]).map((r) => {
        const p = point(r['geometry']);
        if (!p || r['id'] === undefined) return null;
        return {
          sourceId: String(r['id']),
          ...p,
          title: readable(text(r['title'])) || 'Aseo público',
          address: orNull(readable(text(r['calle']))),
          properties: {
            horario: orNull(text(r['horario'])),
            accesibilidad: orNull(text(r['accesibilidad'])),
          },
          line: null,
          sourceUpdatedAt: typeof r['lastUpdated'] === 'string' ? r['lastUpdated'] : null,
        };
      }),
    );
  },
};

export const SOURCES: Record<LayerSlug, Source> = {
  obras,
  'aparcamiento-pmr': aparcamiento,
  aseos,
};
