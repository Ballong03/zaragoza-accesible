import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { OfficialWorksService } from '../../core/official/official-works.service';
import type { OfficialWork } from '../../core/official/official.models';
import { ReportsApiService } from '../../core/reports/reports-api.service';
import type { PublicReport } from '../../core/reports/reports.models';
import { AlertsPage } from './alerts.page';

const obras: PublicReport = {
  id: '1', lon: -0.881, lat: 41.651, description: 'Valla en la acera del Coso', status: 'aceptado', hasPhoto: false,
  expectedEndDate: '2026-12-31', createdAt: '2026-11-24T10:00:00Z',
  type: { slug: 'obras', name: 'Obras', icon: '🚧', blocksPath: true },
};
const ascensor: PublicReport = { ...obras, id: '2', description: 'Ascensor parado', expectedEndDate: null, type: { slug: 'ascensor-averiado', name: 'Ascensor averiado', icon: '🛗', blocksPath: true } };
const oficial: OfficialWork = {
  id: 'zgz-1', source: 'ayuntamiento', lon: -0.882, lat: 41.652, title: 'CALLE DEL CARMEN', address: 'CARMEN, 10',
  description: 'Entre Hernán Cortés y Sagasta · Renovación de aceras', line: null, expectedEndDate: '2027-01-31',
  type: { slug: 'obras', name: 'Obras', icon: '🚧', blocksPath: true }, properties: {},
};

function setup(active: () => Promise<PublicReport[]>, works: () => Promise<OfficialWork[]>) {
  TestBed.configureTestingModule({
    imports: [AlertsPage],
    providers: [
      provideRouter([{ path: 'avisos', component: AlertsPage }]),
      { provide: ReportsApiService, useValue: { active: vi.fn(active) } },
      { provide: OfficialWorksService, useValue: { works: vi.fn(works) } },
    ],
  });
}
async function render(url = '/avisos') {
  await TestBed.inject(Router).navigateByUrl(url);
  const f = TestBed.createComponent(AlertsPage);
  document.body.appendChild(f.nativeElement);
  for (let i = 0; i < 3; i++) {
    f.detectChanges();
    await f.whenStable();
    await new Promise((r) => setTimeout(r));
  }
  f.detectChanges();
  const el = f.nativeElement as HTMLElement;
  const tabs = () => [...el.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
  /** Lo que oye el lector de pantalla: el texto sin lo marcado aria-hidden. */
  const spoken = (n: Element) => {
    const c = n.cloneNode(true) as Element;
    c.querySelectorAll('[aria-hidden="true"]').forEach((x) => x.remove());
    return c.textContent!.replace(/\s+/g, ' ').trim();
  };
  const panel = () => el.querySelector<HTMLElement>('[role="tabpanel"]')!;
  return { f, el, tabs, panel, spoken };
}
const ok = () => {
  setup(async () => [obras, ascensor], async () => [oficial]);
};

describe('AlertsPage', () => {
  afterEach(() => document.body.querySelectorAll('app-alerts-page').forEach((n) => n.remove()));

  it('tiene h1 «Avisos», la intro y dos pestañas con sus totales', async () => {
    ok();
    const { el, tabs, spoken } = await render();
    expect(el.querySelectorAll('h1')).toHaveLength(1);
    expect(el.querySelector('h1')!.textContent!.trim()).toBe('Avisos');
    expect(el.textContent).toContain(
      'Avisos activos en Zaragoza: los que envían los vecinos, ya revisados, y las obras y cortes que publica el Ayuntamiento.',
    );
    expect(tabs().map(spoken)).toEqual([
      'De usuarios (2)',
      'Del Ayuntamiento (1)',
    ]);
    expect(el.querySelector('[role="tablist"]')).not.toBeNull();
  });

  it('De usuarios: tipo, descripción, fin previsto y «Ver en el mapa» a /?lon=&lat=', async () => {
    ok();
    const { panel } = await render();
    const items = [...panel().querySelectorAll('li')];
    const t0 = items[0]!.textContent!.replace(/\s+/g, ' ');
    expect(t0).toContain('Obras');
    expect(t0).toContain('Valla en la acera del Coso');
    expect(t0).toContain('Fin previsto: 31/12/2026');
    expect(items[0]!.querySelector('a')!.textContent!.trim()).toBe('Ver en el mapa');
    expect(items[0]!.querySelector('a')!.getAttribute('href')).toBe('/?lon=-0.881&lat=41.651');
    expect(items[1]!.textContent).not.toContain('Fin previsto');
  });

  it('Del Ayuntamiento: etiqueta, dirección, descripción y «Ver en el mapa»', async () => {
    ok();
    const { panel } = await render('/avisos?ver=ayuntamiento');
    const li = panel().querySelector('li')!;
    const t = li.textContent!.replace(/\s+/g, ' ');
    expect(t).toContain('Ayuntamiento');
    expect(t).toContain('CARMEN, 10');
    expect(t).toContain('Entre Hernán Cortés y Sagasta · Renovación de aceras');
    expect(t).toContain('Fin previsto: 31/01/2027');
    expect(li.querySelector('a')!.getAttribute('href')).toBe('/?lon=-0.882&lat=41.652');
  });

  it('cada «Ver en el mapa» lleva contexto oculto y solo la pestaña activa tiene aria-controls', async () => {
    ok();
    const { panel, tabs } = await render();
    const a = panel().querySelector('a')!;
    expect(a.getAttribute('aria-label')).toBe('Ver en el mapa: Obras — Valla en la acera del Coso');
    expect(a.textContent!.trim()).toBe('Ver en el mapa');
    expect(tabs()[0]!.getAttribute('aria-controls')).toBe('panel-usuarios');
    expect(tabs()[1]!.getAttribute('aria-controls')).toBeNull();
    const r2 = await render('/avisos?ver=ayuntamiento');
    expect(r2.panel().querySelector('a')!.getAttribute('aria-label')).toBe('Ver en el mapa: CARMEN, 10');
  });

  it('?ver=ayuntamiento abre esa pestaña; un valor desconocido abre De usuarios', async () => {
    ok();
    let r = await render('/avisos?ver=ayuntamiento');
    expect(r.tabs()[1]!.getAttribute('aria-selected')).toBe('true');
    r.f.destroy();
    r = await render('/avisos?ver=otra');
    expect(r.tabs()[0]!.getAttribute('aria-selected')).toBe('true');
    expect(r.tabs()[1]!.getAttribute('tabindex')).toBe('-1');
  });

  it('las flechas cambian de pestaña, mueven el foco y actualizan ?ver=', async () => {
    ok();
    const { f, tabs } = await render();
    tabs()[0]!.focus();
    tabs()[0]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    await f.whenStable();
    f.detectChanges();
    expect(tabs()[1]!.getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(tabs()[1]);
    expect(TestBed.inject(Router).url).toBe('/avisos?ver=ayuntamiento');
    tabs()[1]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    await f.whenStable();
    f.detectChanges();
    expect(tabs()[0]!.getAttribute('aria-selected')).toBe('true');
  });

  it('si falla una fuente, su pestaña muestra el error y la otra sus avisos', async () => {
    setup(async () => [obras], async () => {
      throw new Error('x');
    });
    const { panel } = await render();
    expect(panel().textContent).toContain('Valla en la acera del Coso');
    const r2 = await render('/avisos?ver=ayuntamiento');
    expect(r2.panel().textContent).toContain('No se han podido cargar los avisos del Ayuntamiento.');
  });

  it('si fallan los avisos de usuarios lo dice', async () => {
    setup(async () => {
      throw new Error('x');
    }, async () => [oficial]);
    const { panel } = await render();
    expect(panel().textContent).toContain('No se han podido cargar los avisos.');
  });

  it('vacías muestran «No hay avisos …»', async () => {
    setup(async () => [], async () => []);
    const { panel } = await render();
    expect(panel().textContent).toContain('No hay avisos de usuarios activos.');
    const r2 = await render('/avisos?ver=ayuntamiento');
    expect(r2.panel().textContent).toContain('No hay avisos del Ayuntamiento activos.');
  });

  it('mientras carga muestra el esqueleto y la pestaña sin número', async () => {
    setup(() => new Promise(() => undefined), () => new Promise(() => undefined));
    const { el, tabs } = await render();
    expect(el.querySelector('app-skeleton-list')).not.toBeNull();
    expect(tabs()[0]!.textContent!.trim()).toBe('De usuarios');
    expect(tabs()[1]!.textContent!.trim()).toBe('Del Ayuntamiento');
  });
});
