import { formatDate } from '../reports/report-format';
import type { OfficialFeature, OfficialSlug } from './official.models';

const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);

/** Líneas de texto con los datos de un punto oficial (para la ficha del mapa y la lista). */
export function officialDetails(slug: OfficialSlug, f: OfficialFeature): string[] {
  const p = f.properties;
  const lines: (string | null)[] = [];
  if (slug === 'obras') {
    lines.push(
      str(p['tipo']) && `Tipo: ${p['tipo']}`,
      str(p['tramo']) && `Tramo: ${p['tramo']}`,
      str(p['motivo']) && `Motivo: ${p['motivo']}`,
    );
    const inicio = str(p['inicio']);
    const fin = str(p['fin']);
    if (inicio && fin) lines.push(`Del ${formatDate(inicio)} al ${formatDate(fin)}`);
    else if (fin) lines.push(`Hasta el ${formatDate(fin)}`);
    lines.push(str(p['observaciones']));
  } else if (slug === 'aparcamiento-pmr') {
    const n = Number(p['plazas']);
    if (Number.isFinite(n) && n > 0) lines.push(`${n} ${n === 1 ? 'plaza' : 'plazas'}`);
    lines.push(str(p['horario']) && `Horario: ${p['horario']}`, str(p['tipoReserva']));
  } else {
    lines.push(str(p['horario']) && `Horario: ${p['horario']}`, str(p['accesibilidad']) && `Accesibilidad: ${p['accesibilidad']}`);
  }
  return lines.filter((l): l is string => !!l);
}
