/**
 * Las indicaciones de OpenRouteService llegan de usted («Gire a la izquierda», «Llegar a su destino»).
 * La app habla de tú: se pasan a tuteo con las plantillas que usa ORS en español.
 */
const RULES: [RegExp, string][] = [
  [/^Gire\b/, 'Gira'],
  [/^Continúe a\b/, 'Sigue por'],
  [/^Continúe\b/, 'Sigue'],
  [/^Mant[eé]ngase\b/, 'Mantente'],
  [/^Mantenga\b/, 'Mantente'],
  [/^Diríjase\b/, 'Ve'],
  [/^Entre\b/, 'Entra'],
  [/^Salga\b/, 'Sal'],
  [/^Tome\b/, 'Toma'],
  [/^Dé la vuelta\b/, 'Da la vuelta'],
  [/^Haga un cambio de sentido\b/, 'Da la vuelta'],
  [/^Llegar a su destino\b/, 'Llegas a tu destino'],
  [/^Llegar a\b/, 'Llegas a'],
  [/\by tome\b/g, 'y toma'],
  [/\by salga\b/g, 'y sal'],
  [/\bsu destino\b/g, 'tu destino'],
];

export function tuteo(instruction: string): string {
  return RULES.reduce((s, [re, to]) => s.replace(re, to), instruction);
}

/** Pasos más cortos que esto se juntan con el siguiente («Gira a la izquierda y enseguida gira a la derecha…»). */
export const SHORT_STEP_M = 15;

const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

export interface MergeableStep {
  instruction: string;
  distanceM: number;
  durationS: number;
  type: number;
}

/**
 * Junta cada paso de menos de 15 m con el siguiente, sin perder el giro: «A y enseguida b».
 * La salida (11) y la llegada (10) no se juntan. Devuelve los pasos y, para cada paso original, su índice nuevo.
 */
export function mergeShortSteps<T extends MergeableStep>(
  steps: T[],
): { steps: T[]; indexOf: number[] } {
  const out: T[] = [];
  const indexOf: number[] = [];
  let pending: T | null = null;
  let pendingFrom: number[] = [];
  steps.forEach((st, i) => {
    let cur = st;
    if (pending) {
      // Si el primero era «recto» (6), la flecha y la calle son las del giro que sigue.
      const straight = pending.type === 6;
      cur = {
        ...pending,
        ...(straight
          ? { type: st.type, ...('name' in st ? { name: (st as { name?: unknown }).name } : {}) }
          : {}),
        instruction: `${pending.instruction} y enseguida ${lowerFirst(st.instruction)}`,
        distanceM: pending.distanceM + st.distanceM,
        durationS: pending.durationS + st.durationS,
      };
    }
    const from = [...pendingFrom, i];
    const canMerge =
      cur.distanceM < SHORT_STEP_M &&
      st.type !== 10 &&
      st.type !== 11 &&
      i + 1 < steps.length &&
      steps[i + 1]!.type !== 10;
    if (canMerge) {
      pending = cur;
      pendingFrom = from;
      return;
    }
    out.push(cur);
    for (const j of from) indexOf[j] = out.length - 1;
    pending = null;
    pendingFrom = [];
  });
  return { steps: out, indexOf };
}
