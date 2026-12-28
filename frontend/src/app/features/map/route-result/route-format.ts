/** 850 → "850 m"; 1234 → "1,2 km". Con espacio de no separación: el número y la unidad no se parten de línea. */
export function formatDistance(m: number): string {
  if (m < 1000) return `${Math.round(m)}\u00a0m`;
  return `${(m / 1000).toFixed(1).replace('.', ',')}\u00a0km`;
}

/** 61 → "1 min"; 3900 → "1 h 5 min". Nunca menos de 1 min. Espacios de no separación. */
export function formatDuration(s: number): string {
  const min = Math.max(1, Math.round(s / 60));
  if (min < 60) return `${min}\u00a0min`;
  const h = Math.floor(min / 60);
  const rest = min % 60;
  return rest ? `${h}\u00a0h ${rest}\u00a0min` : `${h}\u00a0h`;
}
