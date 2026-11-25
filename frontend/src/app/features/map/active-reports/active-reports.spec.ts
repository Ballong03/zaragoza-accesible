import { TestBed } from '@angular/core/testing';
import type { PublicReport } from '../../../core/reports/reports.models';
import type { OfficialWork } from '../../../core/official/official.models';
import { ActiveReportsList } from './active-reports';

const obras: PublicReport = {
  id: '1', lon: -0.88, lat: 41.65, description: 'Valla en la acera del Coso', status: 'aceptado', hasPhoto: false,
  expectedEndDate: '2026-12-31', createdAt: '2026-11-24T10:00:00Z',
  type: { slug: 'obras', name: 'Obras', icon: '🚧', blocksPath: true },
};
const ascensor: PublicReport = { ...obras, id: '2', description: 'Ascensor de la estación parado', expectedEndDate: null, type: { slug: 'ascensor-averiado', name: 'Ascensor averiado', icon: '🛗', blocksPath: true } };

const oficial: OfficialWork = {
  id: 'zgz-1', source: 'ayuntamiento', lon: -0.88, lat: 41.65, title: 'CALLE DEL CARMEN', address: 'CARMEN, 10',
  description: 'Entre Hernán Cortés y Sagasta · Renovación de aceras', line: null, expectedEndDate: '2027-01-31',
  type: { slug: 'obras', name: 'Obras', icon: '🚧', blocksPath: true }, properties: {},
};

function render(reports: PublicReport[], officialWorks: OfficialWork[] = []) {
  const f = TestBed.createComponent(ActiveReportsList);
  f.componentRef.setInput('reports', reports);
  f.componentRef.setInput('officialWorks', officialWorks);
  f.detectChanges();
  return f.nativeElement as HTMLElement;
}

describe('ActiveReportsList', () => {
  it('muestra "Avisos activos en el mapa (2)" y cada aviso con su tipo y descripción', () => {
    const el = render([obras, ascensor]);
    expect(el.querySelector('summary')?.textContent).toContain('Avisos activos en el mapa (2)');
    const items = [...el.querySelectorAll('li')].map((li) => li.textContent!.replace(/\s+/g, ' ').trim());
    expect(items[0]).toContain('Obras');
    expect(items[0]).toContain('Valla en la acera del Coso');
    expect(items[0]).toContain('Fin previsto: 31/12/2026');
    expect(items[1]).toContain('Ascensor averiado');
    expect(items[1]).not.toContain('Fin previsto');
  });

  it('sin avisos dice "No hay avisos activos."', () => {
    expect(render([]).textContent).toContain('No hay avisos activos.');
  });

  it('lista también las obras del Ayuntamiento con la etiqueta «Ayuntamiento» y cuenta el total', () => {
    const el = render([obras], [oficial]);
    expect(el.querySelector('summary')?.textContent).toContain('Avisos activos en el mapa (2)');
    const items = [...el.querySelectorAll('li')].map((li) => li.textContent!.replace(/\s+/g, ' ').trim());
    const o = items.find((t) => t.includes('CARMEN, 10'))!;
    expect(o).toContain('Ayuntamiento');
    expect(o).toContain('Entre Hernán Cortés y Sagasta · Renovación de aceras');
    expect(o).toContain('Fin previsto: 31/01/2027');
    expect(render([], [oficial]).textContent).not.toContain('No hay avisos activos.');
  });
});
