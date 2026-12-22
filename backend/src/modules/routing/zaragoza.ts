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

/** Como mucho se enseñan estas sugerencias al escribir una dirección. */
export const MAX_SUGGESTIONS = 4;

/** Quita el país del final de la etiqueta: todas las direcciones son de España. */
export function shortLabel(label: string): string {
  return label.replace(/,\s*España\s*$/i, '');
}

function sameText(label: string): string {
  return label
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Sugerencias para el buscador: etiqueta corta, sin repetidas (sin contar acentos ni mayúsculas), como mucho 4. */
export function cleanPlaces<T extends { label: string }>(places: T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const p of places) {
    const label = shortLabel(p.label);
    const key = sameText(label);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push({ ...p, label });
    if (out.length === MAX_SUGGESTIONS) break;
  }
  return out;
}
