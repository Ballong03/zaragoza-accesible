import { TestBed } from '@angular/core/testing';
import { OfficialLayersService } from '../../../core/official/official-layers.service';
import type { OfficialFeature, OfficialLayer } from '../../../core/official/official.models';
import { OfficialLayersPanel } from './official-layers';

const layer = (slug: OfficialLayer['slug'], name: string, count: number, synced = true): OfficialLayer => ({
  slug,
  name,
  count,
  syncedAt: synced ? '2026-11-25T05:23:00Z' : null,
  sourceUpdatedAt: null,
  sourceUrl: 'https://www.zaragoza.es/x',
  lastError: null,
});
const feat = (id: number, lon: number, lat: number, o: Partial<OfficialFeature> = {}): OfficialFeature => ({
  id,
  lon,
  lat,
  title: `Punto ${id}`,
  address: `Calle ${id}`,
  properties: {},
  line: null,
  ...o,
});

function setup(layers: OfficialLayer[], features: Record<string, OfficialFeature[]> = {}) {
  const api = {
    layers: vi.fn(async () => layers),
    features: vi.fn(async (slug: string) => features[slug] ?? []),
  };
  TestBed.configureTestingModule({ imports: [OfficialLayersPanel], providers: [{ provide: OfficialLayersService, useValue: api }] });
  return api;
}
async function settle(f: ReturnType<typeof TestBed.createComponent<OfficialLayersPanel>>) {
  for (let i = 0; i < 3; i++) {
    f.detectChanges();
    await f.whenStable();
    await new Promise((r) => setTimeout(r));
  }
  f.detectChanges();
}
async function render(center: { lon: number; lat: number } | null = null) {
  const f = TestBed.createComponent(OfficialLayersPanel);
  f.componentRef.setInput('center', center);
  await settle(f);
  const el = f.nativeElement as HTMLElement;
  const emitted: Record<string, OfficialFeature[]>[] = [];
  f.componentInstance.changed.subscribe((v) => emitted.push(v));
  const toggle = async (slug: string) => {
    el.querySelector<HTMLInputElement>(`#capa-${slug}`)!.click();
    await settle(f);
  };
  return { f, el, emitted, toggle };
}
const all = [layer('obras', 'Obras y cortes', 73), layer('aparcamiento-pmr', 'Aparcamiento PMR', 1236), layer('aseos', 'Aseos públicos', 49)];

describe('OfficialLayersPanel', () => {
  it('muestra las tres casillas apagadas con nombre, número y fecha de copia', async () => {
    setup(all);
    const { el } = await render();
    expect(el.querySelector('summary')?.textContent).toContain('Datos del Ayuntamiento');
    for (const [slug, text] of [['obras', 'Obras y cortes (73)'], ['aparcamiento-pmr', 'Aparcamiento PMR (1236)'], ['aseos', 'Aseos públicos (49)']]) {
      const box = el.querySelector<HTMLInputElement>(`#capa-${slug}`)!;
      expect(box.type).toBe('checkbox');
      expect(box.checked).toBe(false);
      expect(el.querySelector(`label[for="capa-${slug}"]`)?.textContent).toContain(text);
    }
    expect(el.textContent).toContain('Datos del Ayuntamiento de Zaragoza · copiados el 25/11/2026');
  });

  it('capa sin sincronizar → casilla deshabilitada con «(sin datos todavía)»', async () => {
    setup([layer('obras', 'Obras y cortes', 0, false), all[1]!, all[2]!]);
    const { el } = await render();
    expect(el.querySelector<HTMLInputElement>('#capa-obras')!.disabled).toBe(true);
    expect(el.querySelector('label[for="capa-obras"]')?.textContent).toContain('(sin datos todavía)');
  });

  it('encender carga la capa una vez y emite changed; apagar la quita', async () => {
    const api = setup(all, { aseos: [feat(1, -0.88, 41.65)] });
    const { emitted, toggle } = await render();
    await toggle('aseos');
    expect(api.features).toHaveBeenCalledWith('aseos');
    expect(emitted.at(-1)).toEqual({ aseos: [feat(1, -0.88, 41.65)] });
    await toggle('aseos');
    expect(emitted.at(-1)).toEqual({});
  });

  it('la lista de una capa encendida enseña sus puntos como texto', async () => {
    setup(all, { obras: [feat(1, -0.88, 41.65, { title: 'Coso', properties: { tipo: 'Obras', inicio: '2026-01-01', fin: '2026-12-31' } })] });
    const { el, toggle } = await render();
    await toggle('obras');
    const list = el.querySelector('details.za-official__list')!;
    expect(list.querySelector('summary')?.textContent).toContain('Obras y cortes (1)');
    expect(list.textContent).toContain('Coso');
    expect(list.textContent).toContain('Del 01/01/2026 al 31/12/2026');
  });

  it('la lista de aparcamiento muestra las 50 más cercanas al centro y la nota', async () => {
    const many = Array.from({ length: 80 }, (_, i) => feat(i, -0.88 + i * 0.001, 41.65));
    setup(all, { 'aparcamiento-pmr': many });
    const { el, toggle } = await render({ lon: -0.88, lat: 41.65 });
    await toggle('aparcamiento-pmr');
    const list = el.querySelector('details.za-official__list')!;
    const items = [...list.querySelectorAll('li')];
    expect(items).toHaveLength(50);
    expect(items[0]!.textContent).toContain('Punto 0');
    expect(items[49]!.textContent).toContain('Punto 49');
    expect(list.textContent).toContain('Mostrando las 50 más cercanas al centro del mapa');
  });

  it('los textos con HTML se muestran como texto', async () => {
    setup(all, { aseos: [feat(1, -0.88, 41.65, { title: '<img src=x onerror=alert(1)>' })] });
    const { el, toggle } = await render();
    await toggle('aseos');
    expect(el.querySelector('img')).toBeNull();
    expect(el.textContent).toContain('<img src=x onerror=alert(1)>');
  });

  it('si la capa no carga, lo dice', async () => {
    const api = setup(all);
    api.features.mockRejectedValueOnce(new Error('x'));
    const { el, toggle } = await render();
    await toggle('obras');
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('No se han podido cargar «Obras y cortes».');
    expect(el.querySelector<HTMLInputElement>('#capa-obras')!.checked).toBe(false);
  });

  it('mientras carga, la casilla no se deshabilita (el foco no se pierde) y avisa con aria-busy', async () => {
    let resolve!: (v: OfficialFeature[]) => void;
    const api = setup(all);
    api.features.mockImplementationOnce(() => new Promise((r) => (resolve = r)));
    const { f, el } = await render();
    const box = el.querySelector<HTMLInputElement>('#capa-aseos')!;
    box.focus();
    box.click();
    f.detectChanges();
    expect(box.disabled).toBe(false);
    expect(box.getAttribute('aria-busy')).toBe('true');
    expect(document.activeElement).toBe(box);
    // Un segundo clic mientras carga no hace nada.
    box.click();
    f.detectChanges();
    expect(api.features).toHaveBeenCalledTimes(1);
    resolve([feat(1, -0.88, 41.65)]);
    await settle(f);
    expect(box.checked).toBe(true);
    expect(box.getAttribute('aria-busy')).toBeNull();
  });
});
