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

/** Obra del Ayuntamiento como aviso oficial: siempre visible y las rutas la esquivan. */
export interface OfficialWork {
  id: string;
  source: 'ayuntamiento';
  lon: number;
  lat: number;
  title: string;
  address: string | null;
  description: string;
  line: { type: 'LineString'; coordinates: [number, number][] } | null;
  expectedEndDate: string | null;
  type: { slug: string; name: string; icon: string; blocksPath: boolean };
  properties: Record<string, string | number | null>;
}

/** Texto del aviso en pantalla cuando la ruta tiene que pasar por obras (decisión de Diego). */
export function worksOnRouteMessage(works: { title: string; address: string | null; tramo: string | null }[]): string {
  const items = works.map((w) => `${w.address || w.title}${w.tramo ? ` (${w.tramo})` : ''}`);
  return `No hay una ruta adaptada a tu perfil que evite todas las obras. Vas a tener que pasar por una calle en obras: ${items.join('; ')}.`;
}
