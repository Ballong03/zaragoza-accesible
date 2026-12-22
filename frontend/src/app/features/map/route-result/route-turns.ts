/** Flecha de cada maniobra de ORS (0 izquierda, 1 derecha, 2/3 cerrada, 4/5 ligera, 6 recto, 7/8 rotonda,
 * 9 media vuelta, 10 llegada, 11 salida, 12/13 mantente). Solo es un apoyo visual: el texto ya lo dice. */
export type Turn =
  | 'left'
  | 'right'
  | 'slight-left'
  | 'slight-right'
  | 'straight'
  | 'roundabout'
  | 'uturn'
  | 'arrive'
  | 'depart';

const BY_TYPE: Record<number, Turn> = {
  0: 'left',
  1: 'right',
  2: 'left',
  3: 'right',
  4: 'slight-left',
  5: 'slight-right',
  6: 'straight',
  7: 'roundabout',
  8: 'roundabout',
  9: 'uturn',
  10: 'arrive',
  11: 'depart',
  12: 'slight-left',
  13: 'slight-right',
};

export function turnOf(type: number | undefined): Turn {
  return (type !== undefined && BY_TYPE[type]) || 'straight';
}

/** Trazos SVG (24×24) de cada flecha. */
export const TURN_PATHS: Record<Turn, string> = {
  straight: 'M12 20V4M6 10l6-6 6 6',
  left: 'M17 20v-6a4 4 0 0 0-4-4H5M9 6l-4 4 4 4',
  right: 'M7 20v-6a4 4 0 0 1 4-4h8M15 6l4 4-4 4',
  'slight-left': 'M15 20v-6L8 7M8 13V7h6',
  'slight-right': 'M9 20v-6l7-7M10 7h6v6',
  roundabout: 'M12 21v-6M12 15a4 4 0 1 0-4-4M8 11V6M8 11h5',
  uturn: 'M8 20V9a4 4 0 0 1 8 0v6M12 11l4 4 4-4',
  arrive: 'M6 21V4M6 4h11l-2.5 4L17 12H6',
  depart: 'M12 20V8M7 13l5-5 5 5M8 4h8',
};
