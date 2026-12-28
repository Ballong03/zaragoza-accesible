import { OfficialWorksService } from '../../core/official/official-works.service';
import { OfficialLayersService } from '../../core/official/official-layers.service';
import { AssistantApiService } from '../../core/assistant/assistant-api.service';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, input, output, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { RoutingApiService } from '../../core/routing/routing-api.service';
import { ReportsApiService } from '../../core/reports/reports-api.service';
import type { PublicReport } from '../../core/reports/reports.models';
import type { LonLat, Place, PublicProfile, RouteResult } from '../../core/routing/routing.models';
import { MapPage } from './map.page';
import { MapView } from './map-view/map-view';
import { IS_CRAWLER } from '../../core/startup/crawler';
import { By } from '@angular/platform-browser';
import { SavedPlacesService } from '../../core/places/saved-places.service';

@Component({ selector: 'app-map-view', template: '' })
class MapViewStub {
  readonly route = input<RouteResult | null>(null);
  readonly from = input<Place | null>(null);
  readonly to = input<Place | null>(null);
  readonly pickMode = input<'from' | 'to' | null>(null);
  readonly reports = input<PublicReport[]>([]);
  readonly focus = input<LonLat | null>(null);
  readonly flyTo = input<{ lon: number; lat: number; n: number } | null>(null);
  readonly picked = output<LonLat>();
  readonly officialFeatures = input<Record<string, unknown[]>>({});
  readonly officialWorks = input<unknown[]>([]);
  readonly centerChanged = output<{ lon: number; lat: number; zoom: number }>();
  readonly canSave = input(false);
  readonly pointAction = output<{ action: 'from' | 'to' | 'save'; point: LonLat }>();
}

const profiles: PublicProfile[] = [
  { slug: 'silla-ruedas', name: 'Silla de ruedas', icon: '♿', description: '', settings: { orsProfile: 'wheelchair', maxInclinePct: 6, maxKerbM: 0.03 } },
  { slug: 'carrito', name: 'Carrito de bebé', icon: '👶', description: '', settings: { orsProfile: 'wheelchair', maxInclinePct: 8, maxKerbM: 0.06 } },
];
const result: RouteResult = {
  status: 'ok', profile: 'carrito', distanceM: 958, durationS: 720, geometry: [[-0.88, 41.65], [-0.88, 41.64]],
  steps: [{ instruction: 'Camina hacia el sur', name: '', distanceM: 958, durationS: 720 }],
  warnings: [], unknownSurfacePct: 0, dataNotice: 'aviso', nearbyReports: [],
};
const activeReport: PublicReport = {
  id: 'a1', lon: -0.88, lat: 41.65, description: 'Obras en el Coso', status: 'aceptado', hasPhoto: false, expectedEndDate: null,
  createdAt: '2026-11-24T10:00:00Z', type: { slug: 'obras', name: 'Obras', icon: '🚧', blocksPath: true },
};
const officialWork = {
  id: 'zgz-1', source: 'ayuntamiento', lon: -0.88, lat: 41.65, title: 'CALLE DEL CARMEN', address: 'CARMEN, 10',
  description: 'Entre A y B', line: null, expectedEndDate: null,
  type: { slug: 'obras', name: 'Obras', icon: '🚧', blocksPath: true }, properties: {},
};
const espana: Place = { label: 'Plaza de España', lon: -0.8834, lat: 41.6517 };
const aragon: Place = { label: 'Plaza Aragón', lon: -0.8835, lat: 41.6468 };

function setup(opts: { loggedIn?: boolean; route?: () => Promise<RouteResult>; geolocation?: Partial<Geolocation> | null; active?: () => Promise<PublicReport[]> } = {}) {
  const reportsApi = { active: vi.fn(opts.active ?? (async () => [activeReport])) };
  const api = {
    profiles: vi.fn(async () => profiles),
    route: vi.fn(opts.route ?? (async () => result)),
    geocode: vi.fn(() => of([])),
    reverse: vi.fn(async () => 'Basílica del Pilar'),
    getMobility: vi.fn(async () => ({ profile: 'carrito', overrides: { maxKerbM: 0.1 } })),
  };
  const savedPlaces = {
    places: signal([]),
    load: async () => undefined,
    create: vi.fn(async (name: string, p: Place) => ({ id: 1, name, ...p })),
  };
  const user = signal(opts.loggedIn ? { id: '1', name: 'Ana', email: 'a@a.es', role: 'user' as const } : null);
  TestBed.configureTestingModule({
    imports: [MapPage],
    providers: [
      provideRouter([]),
      { provide: RoutingApiService, useValue: api },
      { provide: AuthService, useValue: { user, ready: async () => undefined } },
      { provide: ReportsApiService, useValue: reportsApi },
      { provide: AssistantApiService, useValue: { ask: vi.fn() } },
      { provide: OfficialLayersService, useValue: { layers: vi.fn(async () => []), features: vi.fn(async () => []) } },
      { provide: OfficialWorksService, useValue: { works: vi.fn(async () => [officialWork]) } },
      { provide: SavedPlacesService, useValue: savedPlaces },
    ],
  }).overrideComponent(MapPage, { remove: { imports: [MapView] }, add: { imports: [MapViewStub] } });
  if (opts.geolocation !== undefined) {
    Object.defineProperty(navigator, 'geolocation', { value: opts.geolocation, configurable: true });
  }
  return { api, savedPlaces };
}

async function settle(f: { detectChanges(): void; whenStable(): Promise<unknown> }) {
  for (let i = 0; i < 3; i++) {
    f.detectChanges();
    await f.whenStable();
    await new Promise((r) => setTimeout(r));
  }
  f.detectChanges();
}

async function render() {
  const f = TestBed.createComponent(MapPage);
  document.body.appendChild(f.nativeElement);
  // ngOnInit encadena varias esperas (perfiles → sesión → perfil guardado) y ngModel escribe en un microtask.
  for (let i = 0; i < 3; i++) {
    f.detectChanges();
    await f.whenStable();
    await new Promise((r) => setTimeout(r));
  }
  f.detectChanges();
  const page = f.componentInstance as unknown as { from: ReturnType<typeof signal<Place | null>>; to: ReturnType<typeof signal<Place | null>> };
  const el = f.nativeElement as HTMLElement;
  const submit = async () => {
    el.querySelector('#panel-buscar form')!.dispatchEvent(new Event('submit'));
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
  };
  /** «← Cambiar búsqueda» de la vista «Tu ruta». */
  const back = () => {
    [...el.querySelectorAll('button')].find((b) => b.textContent!.includes('Cambiar búsqueda'))!.click();
    f.detectChanges();
  };
  /** Botón «Ver tu ruta» que hay en el formulario cuando ya hay una ruta para lo escrito. */
  const ver = () => el.querySelector<HTMLButtonElement>('.za-btn-ver-ruta');
  return { f, el, page, submit, back, ver };
}

describe('MapPage', () => {
  it('tiene un único h1 "¿A dónde vas?" y un radio por perfil', async () => {
    setup();
    const { el } = await render();
    expect(el.querySelectorAll('h1')).toHaveLength(1);
    expect(el.querySelector('h1')!.textContent).toContain('¿A dónde vas?');
    expect(el.querySelector('fieldset legend')?.textContent).toContain('Me desplazo');
    expect(el.querySelectorAll('input[type="radio"][name="perfil"]')).toHaveLength(2);
  });

  it('sin sesión usa el primer perfil; con sesión el guardado y sus ajustes', async () => {
    setup();
    expect((await render()).el.querySelector<HTMLInputElement>('input[name="perfil"]:checked')!.value).toBe('silla-ruedas');
    TestBed.resetTestingModule();
    const { api } = setup({ loggedIn: true });
    const { el, page, submit } = await render();
    expect(el.querySelector<HTMLInputElement>('input[name="perfil"]:checked')!.value).toBe('carrito');
    page.from.set(espana);
    page.to.set(aragon);
    await submit();
    expect(api.route).toHaveBeenCalledWith({
      from: { lon: espana.lon, lat: espana.lat },
      to: { lon: aragon.lon, lat: aragon.lat },
      profile: 'carrito',
      overrides: { maxKerbM: 0.1 },
    });
  });

  it('pide origen y destino antes de calcular', async () => {
    const { api } = setup();
    const { el, submit } = await render();
    await submit();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Elige el origen y el destino.');
    expect(api.route).not.toHaveBeenCalled();
  });

  it('el error «Elige el origen y el destino» se borra en cuanto se escribe en Origen', async () => {
    setup();
    const { el, f, submit } = await render();
    await submit();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Elige el origen y el destino.');
    const origen = el.querySelector<HTMLInputElement>('#origen')!;
    origen.value = 'Pla';
    origen.dispatchEvent(new Event('input'));
    f.detectChanges();
    expect(el.textContent).not.toContain('Elige el origen y el destino.');
  });

  it('orden de lectura: el panel (título y formulario) va antes que el mapa', async () => {
    setup();
    const { el } = await render();
    const panel = el.querySelector('section.za-map-panel')!;
    const map = el.querySelector('.za-map-stage__map')!;
    expect(panel.compareDocumentPosition(map) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('un origen fuera de Zaragoza muestra el error y no llama a route()', async () => {
    const { api } = setup();
    const { el, page, submit } = await render();
    page.from.set({ label: 'Madrid', lon: -3.7, lat: 40.41 });
    page.to.set(aragon);
    await submit();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain(
      'El origen y el destino deben estar dentro de Zaragoza.',
    );
    expect(api.route).not.toHaveBeenCalled();
  });

  it('mientras calcula, el botón muestra el círculo y aria-busy', async () => {
    setup({ route: () => new Promise(() => undefined) });
    const { f, el, page, submit } = await render();
    page.from.set(espana);
    page.to.set(aragon);
    void submit();
    for (let i = 0; i < 5; i++) await Promise.resolve();
    f.detectChanges();
    const btn = el.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    expect(btn.textContent).toContain('Calculando…');
    expect(btn.querySelector('.za-spin')).not.toBeNull();
    expect(btn.getAttribute('aria-busy')).toBe('true');
  });

  it('pulsar «Calcular ruta» mientras se calcula sola no lo repite y lleva el foco a la ruta cuando llega', async () => {
    let resolve!: (r: RouteResult) => void;
    const { api } = setup({ route: () => new Promise<RouteResult>((r) => (resolve = r)) });
    const { f, el, page, submit } = await render();
    page.from.set(espana);
    page.to.set(aragon);
    await settle(f);
    expect(api.route).toHaveBeenCalledTimes(1);
    const btn = el.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    expect(btn.disabled).toBe(false);
    await submit();
    expect(api.route).toHaveBeenCalledTimes(1);
    resolve(result);
    await settle(f);
    expect(document.activeElement?.textContent).toContain('Tu ruta');
  });

  it('una ruta que llega cuando ya ha cambiado lo pedido no tapa la ruta del asistente', async () => {
    let resolve!: (r: RouteResult) => void;
    setup({ route: () => new Promise<RouteResult>((r) => (resolve = r)) });
    const { f, el, page } = await render();
    page.from.set(espana);
    page.to.set(aragon);
    await settle(f);
    const fromAssistant = { ...result, distance: 1234 };
    (f.componentInstance as unknown as { showAssistantRoute(e: unknown): void }).showAssistantRoute({
      from: aragon, to: espana, profile: 'silla-ruedas', route: fromAssistant,
    });
    await settle(f);
    resolve(result);
    await settle(f);
    expect((f.componentInstance as unknown as { shownResult(): RouteResult | null }).shownResult()).toBe(fromAssistant);
    expect(el.querySelector('app-route-result-panel')).not.toBeNull();
  });

  it('un aviso que llega con la navegación (cuenta borrada) se muestra y recibe el foco', async () => {
    history.replaceState({ notice: 'Tu cuenta se ha borrado.' }, '');
    try {
      setup();
      const { el, f } = await render();
      await settle(f);
      const n = el.querySelector<HTMLElement>('.za-notice')!;
      expect(n.textContent).toContain('Tu cuenta se ha borrado.');
      expect(document.activeElement).toBe(n);
      expect((history.state as { notice?: string }).notice).toBeUndefined();
    } finally {
      history.replaceState(null, '');
    }
  });

  it('el globo del mapa deja el foco en el campo rellenado', async () => {
    setup();
    const { f, el } = await render();
    const stub = f.debugElement.query(By.directive(MapViewStub)).componentInstance as MapViewStub;
    stub.pointAction.emit({ action: 'from', point: { lon: -0.878, lat: 41.656 } });
    await settle(f);
    expect(document.activeElement).toBe(el.querySelector('#origen'));
  });

  it('error 502 del API se muestra en role=alert y el botón vuelve a "Calcular ruta"', async () => {
    setup({
      route: async () => {
        throw new HttpErrorResponse({ status: 502, error: { error: 'No se ha podido calcular la ruta ahora mismo. Inténtalo de nuevo.' } });
      },
    });
    const { el, page, submit } = await render();
    page.from.set(espana);
    page.to.set(aragon);
    await submit();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('No se ha podido calcular la ruta ahora mismo.');
    const btn = el.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    expect(btn.disabled).toBe(false);
    expect(btn.textContent).toContain('Calcular ruta');
  });

  it('al llegar la ruta se muestra el resultado y el foco pasa al <h2> "Tu ruta"', async () => {
    setup();
    const { el, page, submit, f } = await render();
    page.from.set(espana);
    page.to.set(aragon);
    await submit();
    await new Promise((r) => setTimeout(r));
    f.detectChanges();
    expect(el.querySelector('app-route-result-panel h2')?.textContent).toContain('Tu ruta');
    expect(document.activeElement?.tagName).toBe('H2');
  });

  it('geolocalización denegada muestra el mensaje y el formulario sigue usable', async () => {
    setup({
      geolocation: {
        getCurrentPosition: (_ok: PositionCallback, err?: PositionErrorCallback | null) =>
          err?.({ code: 1, message: 'denied' } as GeolocationPositionError),
      },
    });
    const { el, f } = await render();
    el.querySelector<HTMLButtonElement>('[data-testid="usar-ubicacion"]')!.click();
    f.detectChanges();
    expect(el.textContent).toContain('No se ha podido obtener tu ubicación. Escribe la dirección o márcala en el mapa.');
    expect(el.querySelector<HTMLInputElement>('input#origen')!.disabled).toBe(false);
  });

  it('elegir origen en el mapa rellena el origen con la dirección del punto', async () => {
    const { api } = setup();
    const { el, f, page } = await render();
    el.querySelector<HTMLButtonElement>('[data-testid="elegir-origen"]')!.click();
    f.detectChanges();
    expect(el.textContent).toContain('Pulsa en el mapa para elegir el origen');
    (f.componentInstance as unknown as { onPicked(p: LonLat): Promise<void> }).onPicked({ lon: -0.878, lat: 41.656 });
    await f.whenStable();
    await new Promise((r) => setTimeout(r));
    f.detectChanges();
    expect(api.reverse).toHaveBeenCalled();
    expect(page.from()?.label).toBe('Basílica del Pilar');
  });

  it('el aviso de «pulsa en el mapa» sale junto a las fichas y se puede cancelar', async () => {
    setup();
    const { el, f } = await render();
    el.querySelector<HTMLButtonElement>('[data-testid="elegir-destino"]')!.click();
    f.detectChanges();
    const hint = el.querySelector<HTMLElement>('.za-trip-actions + [data-testid="aviso-mapa"]')!;
    expect(hint.textContent).toContain('Pulsa en el mapa para elegir el destino');
    hint.querySelector<HTMLButtonElement>('button')!.click();
    f.detectChanges();
    expect(el.querySelector('[data-testid="aviso-mapa"]')).toBeNull();
    expect(el.querySelector('[data-testid="elegir-destino"]')!.getAttribute('aria-pressed')).toBe('false');
    expect(document.activeElement).toBe(el.querySelector('[data-testid="elegir-destino"]'));
  });

  it('con origen, destino y perfil la ruta se calcula sola, sin mover el foco, y se anuncia', async () => {
    const { api } = setup();
    const { el, f, page, ver } = await render();
    const input = el.querySelector<HTMLInputElement>('#destino')!;
    input.focus();
    page.from.set(espana);
    page.to.set(aragon);
    await settle(f);
    expect(api.route).toHaveBeenCalledTimes(1);
    // Sigue en el formulario (no se te quita de delante); la ruta está en el mapa y a un botón.
    expect(el.querySelector('app-route-result-panel')).toBeNull();
    expect(ver()!.textContent).toContain('Ver tu ruta');
    expect(document.activeElement).toBe(input);
    expect(el.textContent).toContain('Ruta calculada.');
  });

  it('si el cálculo automático falla no se repite solo; cambiar el perfil lo vuelve a intentar', async () => {
    const { api } = setup({
      route: async () => {
        throw new HttpErrorResponse({ status: 502, error: { error: 'No se ha podido calcular la ruta ahora mismo.' } });
      },
    });
    const { el, f, page } = await render();
    page.from.set(espana);
    page.to.set(aragon);
    await settle(f);
    await settle(f);
    expect(api.route).toHaveBeenCalledTimes(1);
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('No se ha podido calcular');
    (f.componentInstance as unknown as { profileSlug: ReturnType<typeof signal<string>> }).profileSlug.set('carrito');
    await settle(f);
    expect(api.route).toHaveBeenCalledTimes(2);
  });

  it('«Salir desde aquí» e «Ir hasta aquí» del globo del mapa rellenan origen y destino', async () => {
    setup();
    const { f, page } = await render();
    const stub = f.debugElement.query(By.directive(MapViewStub)).componentInstance as MapViewStub;
    stub.pointAction.emit({ action: 'to', point: { lon: -0.878, lat: 41.656 } });
    await settle(f);
    expect(page.to()).toEqual({ label: 'Basílica del Pilar', lon: -0.878, lat: 41.656 });
    stub.pointAction.emit({ action: 'from', point: { lon: -0.88, lat: 41.65 } });
    await settle(f);
    expect(page.from()?.label).toBe('Basílica del Pilar');
  });

  it('el globo ofrece «Guardar lugar» solo con sesión', async () => {
    setup();
    const { f } = await render();
    expect((f.debugElement.query(By.directive(MapViewStub)).componentInstance as MapViewStub).canSave()).toBe(false);
    TestBed.resetTestingModule();
    setup({ loggedIn: true });
    const r2 = await render();
    expect((r2.f.debugElement.query(By.directive(MapViewStub)).componentInstance as MapViewStub).canSave()).toBe(true);
  });

  it('«Guardar lugar» abre el diálogo, pide nombre, guarda y anuncia con el foco en el aviso', async () => {
    const { savedPlaces } = setup({ loggedIn: true });
    const { el, f } = await render();
    const stub = f.debugElement.query(By.directive(MapViewStub)).componentInstance as MapViewStub;
    stub.pointAction.emit({ action: 'save', point: { lon: -0.878, lat: 41.656 } });
    await settle(f);
    const dialog = el.querySelector<HTMLDialogElement>('dialog.za-dialog')!;
    expect(dialog.hasAttribute('open')).toBe(true);
    expect(dialog.textContent).toContain('Basílica del Pilar');
    dialog.querySelector('form')!.dispatchEvent(new Event('submit'));
    await settle(f);
    expect(dialog.textContent).toContain('Escribe un nombre para el lugar.');
    expect(savedPlaces.create).not.toHaveBeenCalled();
    dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
    await settle(f);
    expect(dialog.hasAttribute('open')).toBe(false);
    expect(document.activeElement).toBe(el.querySelector('h1'));
    stub.pointAction.emit({ action: 'save', point: { lon: -0.878, lat: 41.656 } });
    await settle(f);
    const name = dialog.querySelector<HTMLInputElement>('#guardar-lugar-nombre')!;
    name.value = 'Casa';
    name.dispatchEvent(new Event('input'));
    dialog.querySelector('form')!.dispatchEvent(new Event('submit'));
    await settle(f);
    expect(savedPlaces.create).toHaveBeenCalledWith('Casa', { label: 'Basílica del Pilar', lon: -0.878, lat: 41.656 });
    expect(dialog.hasAttribute('open')).toBe(false);
    const notice = el.querySelector<HTMLElement>('.za-notice')!;
    expect(notice.textContent).toContain('Guardado como «Casa»');
    expect(document.activeElement).toBe(notice);
  });

  it('con ruta, el mapa solo enseña los avisos y las obras de esa ruta; sin ruta, todos', async () => {
    const other = { ...officialWork, id: 'zgz-2', title: 'OTRA OBRA' };
    setup({ route: async () => ({ ...result, nearbyReports: [], officialWorksOnRoute: [{ id: 'zgz-1', title: 'CALLE DEL CARMEN', address: null, tramo: null }] }) });
    TestBed.overrideProvider(OfficialWorksService, { useValue: { works: vi.fn(async () => [officialWork, other]) } });
    const { f, page, submit, back } = await render();
    const stub = f.debugElement.query(By.directive(MapViewStub)).componentInstance as MapViewStub;
    expect(stub.reports()).toEqual([activeReport]);
    expect(stub.officialWorks()).toHaveLength(2);
    page.from.set(espana);
    page.to.set(aragon);
    await submit();
    expect(stub.reports()).toEqual([]);
    expect((stub.officialWorks() as { id: string }[]).map((w) => w.id)).toEqual(['zgz-1']);
    back();
    page.to.set(null);
    f.detectChanges();
    expect(stub.reports()).toEqual([activeReport]);
    expect(stub.officialWorks()).toHaveLength(2);
  });

  it('«Cambiar búsqueda» lleva el foco a Origen y «Ver tu ruta» lo devuelve al título', async () => {
    setup();
    const { el, f, page, submit, back, ver } = await render();
    page.from.set(espana);
    page.to.set(aragon);
    await submit();
    await settle(f);
    back();
    await settle(f);
    expect(document.activeElement).toBe(el.querySelector('#origen'));
    expect(ver()!.textContent).toContain('Ver tu ruta · 12\u00a0min');
    ver()!.click();
    await settle(f);
    expect(document.activeElement?.textContent).toContain('Tu ruta');
  });

  it('«Ver en el mapa» de unas escaleras centra el mapa en su punto, también si se pulsa dos veces', async () => {
    setup({ route: async () => ({ ...result, stairs: [{ at: [-0.881, 41.651], distanceM: 6, stepIndex: 0 }] }) });
    const { el, f, page, submit } = await render();
    page.from.set(espana);
    page.to.set(aragon);
    await submit();
    await settle(f);
    const stub = f.debugElement.query(By.directive(MapViewStub)).componentInstance as MapViewStub;
    const btn = el.querySelector<HTMLButtonElement>('[aria-label="Ver en el mapa las escaleras del paso 1"]')!;
    btn.click();
    f.detectChanges();
    const first = stub.flyTo();
    expect(first).toMatchObject({ lon: -0.881, lat: 41.651 });
    btn.click();
    f.detectChanges();
    expect(stub.flyTo()).not.toBe(first);
  });

  it('calcular apaga «elegir en el mapa»; si la ruta deja de valer, la siguiente calculada sola no salta a «Tu ruta»', async () => {
    setup();
    const { el, f, page, submit, ver } = await render();
    page.from.set(espana);
    page.to.set(aragon);
    await settle(f);
    el.querySelector<HTMLButtonElement>('[data-testid="elegir-origen"]')!.click();
    f.detectChanges();
    await submit();
    await settle(f);
    expect(el.querySelector('app-route-result-panel')).not.toBeNull();
    expect((f.debugElement.query(By.directive(MapViewStub)).componentInstance as MapViewStub).pickMode()).toBeNull();
    // Cambia el destino desde fuera del formulario (p. ej. el asistente o el globo): la ruta deja de valer.
    page.to.set({ ...aragon, lon: -0.885 });
    await settle(f);
    expect(el.querySelector('app-route-result-panel')).toBeNull();
    expect(ver()).not.toBeNull();
  });

  it('«Ver en el mapa» de unas escaleras lo anuncia', async () => {
    setup({ route: async () => ({ ...result, stairs: [{ at: [-0.881, 41.651], distanceM: 6, stepIndex: 2 }] }) });
    const { el, f, page, submit } = await render();
    page.from.set(espana);
    page.to.set(aragon);
    await submit();
    await settle(f);
    el.querySelector<HTMLButtonElement>('[aria-label="Ver en el mapa las escaleras del paso 3"]')!.click();
    await settle(f);
    expect(el.textContent).toContain('Mapa centrado en las escaleras del paso 3.');
  });

  it('si un nuevo cálculo falla, la ruta anterior desaparece', async () => {
    let fail = false;
    setup({
      route: async () => {
        if (fail) throw new HttpErrorResponse({ status: 503, error: { error: 'Saturado' } });
        return result;
      },
    });
    const { el, page, submit, back, ver } = await render();
    page.from.set(espana);
    page.to.set(aragon);
    await submit();
    expect(el.querySelector('app-route-result-panel')).not.toBeNull();
    back();
    expect(ver()).not.toBeNull();
    fail = true;
    await submit();
    expect(ver()).toBeNull();
    expect(el.querySelector('app-route-result-panel')).toBeNull();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Saturado');
  });

  it('cambiar origen, destino o perfil borra la ruta mostrada', async () => {
    setup();
    const { el, f, page, submit, back, ver } = await render();
    page.from.set(espana);
    page.to.set(aragon);
    await submit();
    expect(el.querySelector('app-route-result-panel')).not.toBeNull();
    back();
    expect(ver()).not.toBeNull();
    el.querySelector<HTMLInputElement>('#perfil-carrito')!.click();
    f.detectChanges();
    expect(ver()).toBeNull();
    await submit();
    back();
    expect(ver()).not.toBeNull();
    page.to.set({ ...aragon, label: 'Otro sitio', lon: -0.88 });
    f.detectChanges();
    expect(ver()).toBeNull();
  });

  it('el botón Intercambiar cambia origen por destino y borra la ruta mostrada', async () => {
    setup();
    const { el, f, page, submit, back, ver } = await render();
    page.from.set(espana);
    page.to.set(aragon);
    await submit();
    expect(el.querySelector('app-route-result-panel')).not.toBeNull();
    back();
    el.querySelector<HTMLButtonElement>('button[aria-label="Intercambiar origen y destino"]')!.click();
    f.detectChanges();
    expect(page.from()).toEqual(aragon);
    expect(page.to()).toEqual(espana);
    expect(ver()).toBeNull();
    expect(el.querySelector<HTMLInputElement>('#origen')!.value).toBe(aragon.label);
  });

  it('intercambiar con el destino vacío deja el origen vacío y pasa el valor al destino', async () => {
    setup();
    const { el, f, page } = await render();
    page.from.set(espana);
    f.detectChanges();
    expect(el.querySelector<HTMLInputElement>('#origen')!.value).toBe(espana.label);
    el.querySelector<HTMLButtonElement>('button[aria-label="Intercambiar origen y destino"]')!.click();
    f.detectChanges();
    expect(page.from()).toBeNull();
    expect(page.to()).toEqual(espana);
    expect(el.querySelector<HTMLInputElement>('#origen')!.value).toBe('');
    expect(el.querySelector<HTMLInputElement>('#destino')!.value).toBe(espana.label);
  });

  it('las fichas dicen «Mi ubicación», «Origen en el mapa» y «Destino en el mapa»', async () => {
    setup();
    const { el } = await render();
    const t = (id: string) => el.querySelector(`[data-testid="${id}"]`)!.textContent!.trim();
    expect(t('usar-ubicacion')).toBe('Mi ubicación');
    expect(t('elegir-origen')).toBe('Origen en el mapa');
    expect(t('elegir-destino')).toBe('Destino en el mapa');
    expect(el.querySelector('[data-testid="elegir-origen"] svg')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('origen y destino están en la tarjeta .za-trip con sus marcas', async () => {
    setup();
    const { el } = await render();
    const trip = el.querySelector('.za-trip')!;
    expect(trip.querySelector('#origen')).not.toBeNull();
    expect(trip.querySelector('#destino')).not.toBeNull();
    expect(trip.querySelectorAll('.za-trip__mark')).toHaveLength(2);
  });

  it('el perfil usa el mosaico (layout tiles)', async () => {
    setup();
    const { el } = await render();
    expect(el.querySelector('app-choice-group .za-choice--tiles')).not.toBeNull();
  });

  it('el panel no lista los avisos ni enlaza a la lista: está en «Avisos» de la cabecera', async () => {
    setup();
    const { el } = await render();
    expect(el.textContent).not.toContain('Avisos activos en el mapa');
    expect(el.textContent).not.toContain('Ver la lista de avisos');
    expect(el.querySelector('a[href="/avisos"]')).toBeNull();
  });

  it('carga los avisos activos y se los pasa a MapView', async () => {
    setup();
    const { f } = await render();
    const stub = f.debugElement.query((d) => d.name === 'app-map-view').componentInstance as MapViewStub;
    expect(stub.reports()).toEqual([activeReport]);
  });

  it('si active() falla, el mapa sigue usable y avisa "No se han podido cargar los avisos."', async () => {
    setup({ active: async () => { throw new Error('caído'); } });
    const { el } = await render();
    expect(el.textContent).toContain('No se han podido cargar los avisos.');
    expect(el.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled).toBe(false);
  });

  it('con ?lon=&lat= de Zaragoza centra el mapa en ese punto (enlace "Ver en el mapa")', async () => {
    setup();
    TestBed.overrideProvider(ActivatedRoute, {
      useValue: { snapshot: { queryParamMap: convertToParamMap({ lon: '-0.8781', lat: '41.6566' }) } },
    });
    const { f } = await render();
    const stub = f.debugElement.query((d) => d.name === 'app-map-view').componentInstance as MapViewStub;
    expect(stub.focus()).toEqual({ lon: -0.8781, lat: 41.6566 });
  });

  it('ignora ?lon=&lat= fuera de Zaragoza o no numéricos', async () => {
    setup();
    TestBed.overrideProvider(ActivatedRoute, {
      useValue: { snapshot: { queryParamMap: convertToParamMap({ lon: '-3.7', lat: 'x' }) } },
    });
    const { f } = await render();
    const stub = f.debugElement.query((d) => d.name === 'app-map-view').componentInstance as MapViewStub;
    expect(stub.focus()).toBeNull();
  });

  it('el asistente se abre desde el botón flotante «Pregúntame» en una ventana; al cerrarla, el foco vuelve al botón', async () => {
    setup();
    const { el, f } = await render();
    expect(el.querySelector('[role="tablist"]')).toBeNull();
    const fab = el.querySelector<HTMLButtonElement>('.za-fab')!;
    expect(fab.textContent!.trim()).toBe('Pregúntame');
    expect(fab.getAttribute('aria-haspopup')).toBe('dialog');
    expect(fab.getAttribute('aria-expanded')).toBe('false');
    const dialog = el.querySelector<HTMLDialogElement>('dialog#chat-asistente')!;
    expect(dialog.querySelector('app-assistant-chat')).not.toBeNull();
    expect(dialog.getAttribute('aria-labelledby')).toBe('chat-titulo');
    expect(dialog.open).toBe(false);
    fab.focus();
    fab.click();
    f.detectChanges();
    expect(dialog.open).toBe(true);
    expect(fab.getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(dialog.querySelector('#pregunta'));
    dialog.querySelector<HTMLButtonElement>('[aria-label="Cerrar el asistente"]')!.click();
    f.detectChanges();
    expect(dialog.open).toBe(false);
    expect(fab.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(fab);
  });

  it('«Ver la ruta en el mapa» desde el chat cierra la ventana y lleva a «Tu ruta»', async () => {
    setup();
    const { el, f } = await render();
    el.querySelector<HTMLButtonElement>('.za-fab')!.click();
    f.detectChanges();
    const chat = f.debugElement.query((d) => d.name === 'app-assistant-chat').componentInstance as {
      routeReady: { emit(v: unknown): void };
      viewRoute: { emit(v: unknown): void };
    };
    const primera = { ...result, distanceM: 111 };
    chat.routeReady.emit({ from: espana, to: aragon, profile: 'carrito', route: primera });
    chat.routeReady.emit({ from: aragon, to: espana, profile: 'carrito', route: result });
    await settle(f);
    // Cambias el formulario: ya no hay ruta que enseñar…
    (f.componentInstance as unknown as { to: { set(p: Place): void } }).to.set({ ...aragon, lon: -0.885 });
    await settle(f);
    // …y «Ver la ruta en el mapa» del primer mensaje enseña justo esa.
    chat.viewRoute.emit({ from: espana, to: aragon, profile: 'carrito', route: primera });
    await settle(f);
    expect(el.querySelector<HTMLDialogElement>('dialog#chat-asistente')!.open).toBe(false);
    expect(document.activeElement?.textContent?.trim()).toBe('Tu ruta');
    const stub = f.debugElement.query(By.directive(MapViewStub)).componentInstance as MapViewStub;
    expect(stub.route()).toBe(primera);
  });

  it('si el asistente responde con la ventana cerrada, la página lo anuncia', async () => {
    setup();
    const { el, f } = await render();
    const chat = f.debugElement.query((d) => d.name === 'app-assistant-chat').componentInstance as {
      replied: { emit(): void };
    };
    chat.replied.emit();
    await settle(f);
    expect(el.textContent).toContain('El asistente ha respondido. Abre «Pregúntame» para verlo.');
  });

  it('routeReady del asistente pinta la ruta y rellena origen, destino y perfil', async () => {
    setup();
    const { el, f } = await render();
    const chat = f.debugElement.query((d) => d.name === 'app-assistant-chat').componentInstance as {
      routeReady: { emit(v: unknown): void };
    };
    chat.routeReady.emit({ from: espana, to: aragon, profile: 'carrito', route: result });
    f.detectChanges();
    const stub = f.debugElement.query((d) => d.name === 'app-map-view').componentInstance as MapViewStub;
    expect(stub.route()).toEqual(result);
    const page = f.componentInstance as unknown as { from: () => Place | null; to: () => Place | null };
    expect(page.from()).toEqual(espana);
    expect(page.to()).toEqual(aragon);
    // En el panel se ve la ruta; con «Cambiar búsqueda», el formulario con el perfil del asistente.
    expect(el.querySelector('app-route-result-panel')).not.toBeNull();
    [...el.querySelectorAll('button')].find((b) => b.textContent!.includes('Cambiar búsqueda'))!.click();
    f.detectChanges();
    expect(el.querySelector<HTMLInputElement>('input[name="perfil"]:checked')!.value).toBe('carrito');
  });

  it('carga las obras oficiales y se las pasa al mapa', async () => {
    setup();
    const { f } = await render();
    const stub = f.debugElement.query((d) => d.name === 'app-map-view').componentInstance as { officialWorks: () => unknown[] };
    expect(stub.officialWorks()).toEqual([officialWork]);
  });
});

describe('MapPage sin servidor', () => {
  const caido = () => {
    const { api } = setup();
    api.profiles.mockRejectedValue(new HttpErrorResponse({ status: 0 }));
  };

  it('a una persona le avisa de que no se puede conectar', async () => {
    caido();
    const { el } = await render();
    expect(el.querySelector('.alert-danger')?.textContent).toContain('No se puede conectar con el servidor');
  });

  it('a un buscador le enseña el formulario sin el error', async () => {
    caido();
    TestBed.overrideProvider(IS_CRAWLER, { useValue: true });
    const { el } = await render();
    expect(el.querySelector('.alert-danger')).toBeNull();
    expect(el.textContent).toContain('¿A dónde vas?');
  });
});
