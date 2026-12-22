/**
 * Textos del Ayuntamiento en lenguaje normal. Llegan en mayúsculas («CALLE JERÓNIMO CÁNCER»), que los lectores de
 * pantalla deletrean, con abreviaturas («C/», «Pza.», «Avda.») y, en las obras, con la calle del revés
 * («CANCER JERONIMO, 8»). Se arreglan al importarlos.
 */

const SMALL = new Set(['de', 'del', 'la', 'las', 'los', 'el', 'y', 'e', 'en', 'a', 'al', 'o']);

const ABBREVIATIONS: [RegExp, string][] = [
  [/(^|[\s(])C\/\s*/gi, '$1Calle '],
  [/(^|[\s(])Pza\.\s*/gi, '$1Plaza '],
  [/(^|[\s(])Pl\.\s*/gi, '$1Plaza '],
  [/(^|[\s(])Avda\.\s*/gi, '$1Avenida '],
  [/(^|[\s(])Av\.\s*/gi, '$1Avenida '],
  [/(^|[\s(])Pº\s*/g, '$1Paseo '],
  [/(^|[\s(])Ps\.\s*/gi, '$1Paseo '],
  [/(^|[\s(])Dr\.\s*/gi, '$1Doctor '],
  [/(^|[\s(])Ctra\.\s*/gi, '$1Carretera '],
];

const hasVowel = (w: string) => /[aeiouáéíóúü]/i.test(w);
/** Números romanos (Siglo XXI, Pío XII); un 1 o 2 letras sueltas como «DI» o «LI» no cuentan. */
const isRoman = (w: string) =>
  w.length > 2 && /^M{0,3}(CM|CD|D?C{0,3})(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$/.test(w);

/** «CALLE DE LA RIBERA» → «Calle de la Ribera». Solo toca textos sin minúsculas; siglas sin vocales (PMR, XXI) se quedan. */
export function titleCase(text: string): string {
  if (/\p{Ll}/u.test(text)) return text;
  // Partículas en minúscula salvo al principio del texto («Al 20» no, «12 al 20» sí).
  return text.replace(/[\p{L}]+/gu, (w, offset: number) => {
    const first = offset === 0;
    const lower = w.toLowerCase();
    const out =
      (!hasVowel(w) && w.length > 1) || isRoman(w)
        ? w
        : !first && SMALL.has(lower)
          ? lower
          : lower.charAt(0).toUpperCase() + lower.slice(1);
    return out;
  });
}

/** Mayúsculas a tipo título, abreviaturas desarrolladas, «null» fuera y espacios limpios. */
export function readable(text: string): string {
  let s = text
    .replace(/\bnull\b/gi, '')
    .replace(/\s+,/g, ',')
    .replace(/\s+/g, ' ')
    .trim();
  s = titleCase(s);
  for (const [re, to] of ABBREVIATIONS) s = s.replace(re, to);
  return s
    .replace(/,(?=\S)/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Plazas PMR: «ALBERTO CASAÑAL SHAKERY 17» → «Alberto Casañal Shakery, 17». */
export function streetAndNumber(street: string, number: string): string {
  const n = number.replace(/\bnull\b/gi, '').trim();
  const st = readable(street);
  return n && st ? `${st}, ${readable(n)}` : st || readable(n);
}

/**
 * Obras: la calle viene del revés («CANCER JERONIMO, 8»), pero el título la trae bien («CALLE JERÓNIMO CÁNCER»).
 * Se usa el título con el número de la calle: «Calle Jerónimo Cáncer, 8». Sin número (o 0), solo el título.
 */
export function worksAddress(title: string, street: string): string {
  const t = readable(title);
  const n = /,\s*([^,]+)$/.exec(street)?.[1]?.trim();
  // Si el título ya trae un número, no se repite.
  return n && n !== '0' && /\d/.test(n) && !/\d/.test(t) ? `${t}, ${readable(n)}` : t;
}
