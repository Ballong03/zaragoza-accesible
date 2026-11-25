import { sql, type SQL } from 'drizzle-orm';
import { officialFeatures } from '../../db/schema.js';

const todayInMadrid = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });

/** Elementos que se muestran hoy: las obras ya terminadas no, aunque sigan en la tabla. */
export const visibleFeatures = (slug: string): SQL | undefined =>
  slug === 'obras'
    ? sql`(${officialFeatures.properties}->>'fin' IS NULL OR ${officialFeatures.properties}->>'fin' >= ${todayInMadrid()})`
    : undefined;
