import { HttpErrorResponse } from '@angular/common/http';
import { Component, input, output } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { ReportsApiService } from '../../../core/reports/reports-api.service';
import type { PublicReport } from '../../../core/reports/reports.models';
import { RoutingApiService } from '../../../core/routing/routing-api.service';
import type { LonLat, Place, RouteResult } from '../../../core/routing/routing.models';
import { MapView } from '../../map/map-view/map-view';
import { NewReportPage } from './new-report.page';

@Component({ selector: 'app-map-view', template: '' })
class MapViewStub {
  readonly route = input<RouteResult | null>(null);
  readonly from = input<Place | null>(null);
  readonly to = input<Place | null>(null);
  readonly pickMode = input<'from' | 'to' | null>(null);
  readonly reports = input<PublicReport[]>([]);
  readonly picked = output<LonLat>();
  readonly officialFeatures = input<Record<string, unknown[]>>({});
  readonly officialWorks = input<unknown[]>([]);
  readonly centerChanged = output<{ lon: number; lat: number; zoom: number }>();
}

const types = [
  { slug: 'obras', name: 'Obras', icon: '🚧', blocksPath: true },
  { slug: 'otro', name: 'Otro problema', icon: 'ℹ️', blocksPath: false },
];
const coso: Place = { label: 'Calle del Coso 10, Zaragoza', lon: -0.878, lat: 41.652 };

function setup(create: (fd: FormData) => Promise<unknown> = async () => ({ id: 'n1' }), query: Record<string, string> = {}) {
  const api = { types: vi.fn(async () => types), create: vi.fn(create) };
  TestBed.configureTestingModule({
    imports: [NewReportPage],
    providers: [
      provideRouter([]),
      { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(query) } } },
      { provide: ReportsApiService, useValue: api },
      { provide: RoutingApiService, useValue: { geocode: () => of([]), reverse: async () => 'Plaza del Pilar' } },
    ],
  }).overrideComponent(NewReportPage, { remove: { imports: [MapView] }, add: { imports: [MapViewStub] } });
  return api;
}

async function render() {
  const f = TestBed.createComponent(NewReportPage);
  document.body.appendChild(f.nativeElement);
  for (let i = 0; i < 3; i++) {
    f.detectChanges();
    await f.whenStable();
    await new Promise((r) => setTimeout(r));
  }
  f.detectChanges();
  const el = f.nativeElement as HTMLElement;
  const page = f.componentInstance as unknown as { place: { set(p: Place | null): void } };
  const set = (sel: string, v: string) => {
    const i = el.querySelector<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(sel)!;
    i.value = v;
    i.dispatchEvent(new Event(i.tagName === 'SELECT' ? 'change' : 'input'));
    f.detectChanges();
  };
  const setFile = (file: File) => {
    const input = el.querySelector<HTMLInputElement>('#foto')!;
    Object.defineProperty(input, 'files', { value: [file], configurable: true });
    input.dispatchEvent(new Event('change'));
    f.detectChanges();
  };
  const submit = async () => {
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    for (let i = 0; i < 2; i++) {
      f.detectChanges();
      await f.whenStable();
      await new Promise((r) => setTimeout(r));
    }
    f.detectChanges();
  };
  return { f, el, page, set, setFile, submit };
}

describe('NewReportPage', () => {
  it('tiene h1, cada campo con label y el contador enlazado con aria-describedby', async () => {
    setup();
    const { el, set } = await render();
    expect(el.querySelector('h1')?.textContent).toContain('Avisar de un problema');
    for (const id of ['lugar', 'descripcion', 'foto']) expect(el.querySelector(`label[for="${id}"]`)).not.toBeNull();
    expect(el.querySelector('fieldset legend')?.textContent).toContain('Tipo de problema');
    set('#descripcion', 'Valla');
    const counter = el.querySelector('#descripcion-contador')!;
    expect(counter.textContent).toContain('5/500');
    expect(el.querySelector('#descripcion')!.getAttribute('aria-describedby')).toContain('descripcion-contador');
    expect(el.textContent).toContain('JPG, PNG o WEBP, hasta 5 MB. Se eliminan los datos de ubicación de la foto.');
  });

  it('sin lugar o con descripción corta muestra errores de campo y no envía', async () => {
    const api = setup();
    const { el, set, submit } = await render();
    set('#descripcion', 'corta');
    await submit();
    expect(el.textContent).toContain('Elige el lugar del problema.');
    expect(el.textContent).toContain('Describe el problema con al menos 10 caracteres.');
    expect(el.querySelector('#descripcion')!.getAttribute('aria-invalid')).toBe('true');
    expect(api.create).not.toHaveBeenCalled();
  });

  it('una foto de 6 MB o de tipo GIF muestra el error y no envía', async () => {
    const api = setup();
    const { el, page, set, setFile, submit } = await render();
    page.place.set(coso);
    set('#descripcion', 'Valla de obras en la acera');
    setFile(new File([new Uint8Array(6 * 1024 * 1024)], 'grande.jpg', { type: 'image/jpeg' }));
    await submit();
    expect(el.textContent).toContain('La foto debe ser JPG, PNG o WEBP de hasta 5 MB.');
    setFile(new File(['GIF89a'], 'anim.gif', { type: 'image/gif' }));
    await submit();
    expect(api.create).not.toHaveBeenCalled();
  });

  it('el tipo se elige con radios y conserva el emoticono', async () => {
    setup();
    const { el } = await render();
    expect(el.querySelector('fieldset legend')?.textContent).toContain('Tipo de problema');
    expect(el.querySelectorAll('input[type="radio"][name="tipo"]')).toHaveLength(2);
    expect(el.querySelector<HTMLInputElement>('#tipo-obras')!.checked).toBe(true);
    expect(el.querySelector('label[for="tipo-obras"]')?.textContent).toContain('🚧');
  });

  it('envía FormData con type, lon, lat, description y photo', async () => {
    const api = setup();
    const { el, f, page, set, setFile, submit } = await render();
    el.querySelector<HTMLInputElement>('#tipo-otro')!.click();
    f.detectChanges();
    page.place.set(coso);
    set('#descripcion', 'Valla de obras en la acera');
    const photo = new File(['jpg'], 'foto.jpg', { type: 'image/jpeg' });
    setFile(photo);
    await submit();
    const fd = api.create.mock.calls[0]![0] as FormData;
    expect(fd.get('type')).toBe('otro');
    expect(fd.get('lon')).toBe(String(coso.lon));
    expect(fd.get('lat')).toBe(String(coso.lat));
    expect(fd.get('description')).toBe('Valla de obras en la acera');
    expect((fd.get('photo') as File).name).toBe('foto.jpg');
  });

  it('tras enviar muestra el mensaje en role=status y vacía el formulario', async () => {
    setup();
    const { el, page, set, submit } = await render();
    page.place.set(coso);
    set('#descripcion', 'Valla de obras en la acera');
    await submit();
    expect(el.querySelector('[role="status"]')?.textContent).toContain(
      '¡Gracias! Tu aviso está pendiente de revisión. Lo verás en «Mis avisos».',
    );
    expect(el.querySelector('[role="status"] a')?.getAttribute('href')).toBe('/cuenta#mis-avisos');
    expect(el.querySelector<HTMLTextAreaElement>('#descripcion')!.value).toBe('');
  });

  it('mientras envía, el botón muestra el círculo y aria-busy', async () => {
    setup(() => new Promise(() => undefined));
    const { f, el, page, set, submit } = await render();
    page.place.set(coso);
    set('#descripcion', 'Valla de obras en la acera');
    void submit();
    for (let i = 0; i < 5; i++) await Promise.resolve();
    f.detectChanges();
    const btn = el.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    expect(btn.querySelector('.za-spin')).not.toBeNull();
    expect(btn.getAttribute('aria-busy')).toBe('true');
  });

  it('un 400 del API se muestra en role=alert y el botón se rehabilita', async () => {
    setup(async () => {
      throw new HttpErrorResponse({ status: 400, error: { error: 'El aviso debe estar dentro de Zaragoza.' } });
    });
    const { el, page, set, submit } = await render();
    page.place.set(coso);
    set('#descripcion', 'Valla de obras en la acera');
    await submit();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('El aviso debe estar dentro de Zaragoza.');
    const btn = el.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    expect(btn.disabled).toBe(false);
    expect(btn.textContent).toContain('Enviar aviso');
  });

  it('al enviar con errores, el foco va al primer campo con error y el lugar queda marcado como no válido', async () => {
    setup();
    const { el, page, set, submit } = await render();
    set('#descripcion', 'Valla de obras en la acera');
    await submit();
    const lugar = el.querySelector('#lugar')!;
    expect(document.activeElement).toBe(lugar);
    expect(lugar.getAttribute('aria-invalid')).toBe('true');
    expect(lugar.getAttribute('aria-describedby')).toContain('lugar-error');
    page.place.set(coso);
    set('#descripcion', 'corta');
    await submit();
    expect(document.activeElement?.id).toBe('descripcion');
  });

  it('con ?lon&lat&tipo&descripcion prellena lugar, tipo y descripción', async () => {
    const api = setup(undefined, { lon: '-0.878', lat: '41.652', tipo: 'otro', descripcion: 'Corte en el Coso entre 1 y 9' });
    const { el, submit } = await render();
    expect(el.querySelector<HTMLInputElement>('#tipo-otro')!.checked).toBe(true);
    expect(el.querySelector<HTMLTextAreaElement>('#descripcion')!.value).toBe('Corte en el Coso entre 1 y 9');
    await submit();
    const fd = api.create.mock.calls[0]![0] as FormData;
    expect(fd.get('type')).toBe('otro');
    expect(fd.get('lon')).toBe('-0.878');
    expect(fd.get('lat')).toBe('41.652');
  });

  it('parámetros inválidos o fuera de Zaragoza no prellenan el lugar', async () => {
    setup(undefined, { lon: '-3.7', lat: '40.4', tipo: 'inventado', descripcion: 'x'.repeat(900) });
    const { el } = await render();
    expect(el.querySelector<HTMLInputElement>('#tipo-obras')!.checked).toBe(true);
    expect(el.querySelector<HTMLTextAreaElement>('#descripcion')!.value).toHaveLength(500);
    expect(el.querySelector<HTMLInputElement>('#lugar')!.value).toBe('');
  });
});
