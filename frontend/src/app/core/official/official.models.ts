export type OfficialSlug = 'obras' | 'aparcamiento-pmr' | 'aseos';

export interface OfficialLayer {
  slug: OfficialSlug;
  name: string;
  count: number;
  syncedAt: string | null;
  sourceUpdatedAt: string | null;
  sourceUrl: string;
  lastError: string | null;
}

export interface OfficialFeature {
  id: number;
  lon: number;
  lat: number;
  title: string;
  address: string | null;
  properties: Record<string, string | number | null>;
  line: { type: 'LineString'; coordinates: [number, number][] } | null;
}

/** Icono de cada capa (decorativo: siempre va con el nombre). */
export const OFFICIAL_ICON: Record<OfficialSlug, string> = {
  obras: '🚧',
  'aparcamiento-pmr': '♿',
  aseos: '🚻',
};

export const OFFICIAL_NAME: Record<OfficialSlug, string> = {
  obras: 'Obras y cortes',
  'aparcamiento-pmr': 'Aparcamiento PMR',
  aseos: 'Aseos públicos',
};

/** A partir de este zoom se pintan las plazas de aparcamiento (son más de mil). */
export const PARKING_MIN_ZOOM = 16;
