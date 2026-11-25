import { sql, type SQL } from 'drizzle-orm';
import { officialFeatures } from '../../db/schema.js';

const todayInMadrid = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });

/** Elementos que se muestran hoy: las obras ya terminadas no, aunque sigan en la tabla. */
export const visibleFeatures = (slug: string): SQL | undefined =>
  slug === 'obras'
    ? sql`(${officialFeatures.properties}->>'fin' IS NULL OR ${officialFeatures.properties}->>'fin' >= ${todayInMadrid()})`
    : undefined;

/** Tipos de incidencia que no afectan a quien va a pie (comparación sin acentos ni mayúsculas). */
const IGNORED_WORK_TYPES = ['cortes de agua'];

/**
 * Obras oficiales que cuentan como aviso: capa obras, visibles hoy y de un tipo que afecta a peatones.
 * Es una lista de exclusión: un tipo nuevo del Ayuntamiento cuenta (se esquiva).
 */
export const activeWorks = (): SQL =>
  sql`${officialFeatures.layerSlug} = 'obras' AND ${visibleFeatures('obras')} AND translate(lower(coalesce(${officialFeatures.properties}->>'tipo', '')), 'áéíóúü', 'aeiouu') NOT IN (${sql.join(
    IGNORED_WORK_TYPES.map((t) => sql`${t}`),
    sql`, `,
  )})`;
