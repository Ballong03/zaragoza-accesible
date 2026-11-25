const NAMED: Record<string, string> = {
  nbsp: ' ',
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  aacute: 'á',
  eacute: 'é',
  iacute: 'í',
  oacute: 'ó',
  uacute: 'ú',
  Aacute: 'Á',
  Eacute: 'É',
  Iacute: 'Í',
  Oacute: 'Ó',
  Uacute: 'Ú',
  ntilde: 'ñ',
  Ntilde: 'Ñ',
  uuml: 'ü',
  Uuml: 'Ü',
  ordm: 'º',
  ordf: 'ª',
  iexcl: '¡',
  iquest: '¿',
  euro: '€',
  middot: '·',
  laquo: '«',
  raquo: '»',
  hellip: '…',
};

/**
 * Texto plano a partir del HTML de los datos del Ayuntamiento: quita etiquetas, decodifica entidades
 * y colapsa espacios. Nunca se muestra su HTML tal cual.
 */
export function plainText(html: string | null | undefined): string {
  if (!html) return '';
  return (
    html
      .replace(/<(br|\/p|\/li|\/div)\s*\/?>/gi, ' ')
      .replace(/<[^>]*>/g, '')
      .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, code: string) => {
        if (code[0] === '#') {
          const n =
            code[1]?.toLowerCase() === 'x'
              ? parseInt(code.slice(2), 16)
              : parseInt(code.slice(1), 10);
          // El nulo lo rechaza Postgres y fuera de rango String.fromCodePoint lanza: se descartan.
          return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
        }
        return NAMED[code] ?? m;
      })
      // Caracteres de control (incluido el nulo): no son texto y Postgres no acepta \u0000.
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
  );
}
