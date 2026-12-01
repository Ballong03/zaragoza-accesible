import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SavedPlacesService, type SavedPlace } from '../../../core/places/saved-places.service';
import { RoutingApiService } from '../../../core/routing/routing-api.service';
import type { Place } from '../../../core/routing/routing.models';
import { MySavedPlaces } from './saved-places';

const casa: SavedPlace = { id: 1, name: 'Casa', label: 'Calle Alfonso I, 10', lon: -0.88, lat: 41.65 };
const pilar: Place = { label: 'Plaza del Pilar', lon: -0.878, lat: 41.656 };

function setup(initial: SavedPlace[] | null = []) {
  const places = signal<SavedPlace[]>(initial ?? []);
  const api = {
    places,
    loaded: signal(initial !== null),
    failed: signal(false),
    load: vi.fn(async () => undefined),
    create: vi.fn(async (name: string, p: Place) => {
      const c = { id: 9, name, label: p.label, lon: p.lon, lat: p.lat };
      places.update((l) => [...l, c]);
      return c;
    }),
    update: vi.fn(async (id: number, patch: { name?: string }) => {
      places.update((l) => l.map((x) => (x.id === id ? { ...x, ...patch } : x)));
      return places().find((x) => x.id === id)!;
    }),
    remove: vi.fn(async (id: number) => places.update((l) => l.filter((x) => x.id !== id))),
  };
  TestBed.configureTestingModule({
    imports: [MySavedPlaces],
    providers: [
      { provide: SavedPlacesService, useValue: api },
      { provide: RoutingApiService, useValue: { geocode: () => ({ pipe: () => ({ subscribe: () => undefined }) }) } },
    ],
  });
  return api;
}
async function render() {
  const f = TestBed.createComponent(MySavedPlaces);
  document.body.appendChild(f.nativeElement);
  f.detectChanges();
  await f.whenStable();
  f.detectChanges();
  const el = f.nativeElement as HTMLElement;
  const btn = (name: string) => [...el.querySelectorAll('button')].find((b) => b.textContent!.trim() === name)!;
  const setName = (v: string) => {
    const i = el.querySelector<HTMLInputElement>('#lugar-nombre')!;
    i.value = v;
    i.dispatchEvent(new Event('input'));
    f.detectChanges();
  };
  const settle = async () => {
    await f.whenStable();
    f.detectChanges();
  };
  return { f, el, btn, setName, settle };
}

describe('MySavedPlaces', () => {
  afterEach(() => document.body.querySelectorAll('app-my-saved-places').forEach((n) => n.remove()));

  it('sin lugares muestra el texto de ayuda y el formulario', async () => {
    setup([]);
    const { el } = await render();
    expect(el.querySelector('h2')!.textContent).toContain('Mis lugares');
    expect(el.textContent).toContain(
      'Todavía no tienes lugares guardados. Guarda los sitios a los que vas a menudo para elegirlos rápido como origen o destino.',
    );
    expect(el.querySelector('label[for="lugar-nombre"]')).not.toBeNull();
    expect(el.querySelector('#lugar-direccion')).not.toBeNull();
  });

  it('añadir con nombre y dirección anuncia «Lugar guardado.» y vacía el formulario', async () => {
    const api = setup([]);
    const { f, el, btn, setName, settle } = await render();
    setName('  Trabajo ');
    (f.componentInstance as unknown as { place: { set(p: Place): void } }).place.set(pilar);
    f.detectChanges();
    btn('Guardar lugar').click();
    await settle();
    expect(api.create).toHaveBeenCalledWith('Trabajo', pilar);
    expect(el.querySelector('[role="status"]')!.textContent).toContain('Lugar guardado.');
    expect(el.querySelector<HTMLInputElement>('#lugar-nombre')!.value).toBe('');
    expect(el.textContent).toContain('Trabajo');
  });

  it('sin nombre o sin dirección no envía y lo dice', async () => {
    const api = setup([]);
    const { el, btn, settle } = await render();
    btn('Guardar lugar').click();
    await settle();
    expect(api.create).not.toHaveBeenCalled();
    expect(el.textContent).toContain('Escribe un nombre para el lugar.');
    expect(el.textContent).toContain('Elige la dirección de la lista.');
  });

  it('el 409 del servidor se muestra en role=alert', async () => {
    const api = setup([casa]);
    api.create.mockRejectedValueOnce(
      new HttpErrorResponse({ status: 409, error: { error: 'Ya tienes un lugar con ese nombre.' } }),
    );
    const { f, el, btn, setName, settle } = await render();
    setName('casa');
    (f.componentInstance as unknown as { place: { set(p: Place): void } }).place.set(pilar);
    btn('Guardar lugar').click();
    await settle();
    expect(el.querySelector('[role="alert"]')!.textContent).toContain('Ya tienes un lugar con ese nombre.');
  });

  it('lista los lugares; editar y cancelar; editar y guardar', async () => {
    const api = setup([casa]);
    const { el, btn, setName, settle } = await render();
    const li = el.querySelector('li')!;
    expect(li.textContent).toContain('Casa');
    expect(li.textContent).toContain('Calle Alfonso I, 10');
    [...li.querySelectorAll('button')].find((b) => b.textContent!.trim() === 'Editar')!.click();
    await settle();
    expect(el.querySelector<HTMLInputElement>('#lugar-nombre')!.value).toBe('Casa');
    btn('Cancelar').click();
    await settle();
    expect(el.querySelector<HTMLInputElement>('#lugar-nombre')!.value).toBe('');
    [...el.querySelector('li')!.querySelectorAll('button')].find((b) => b.textContent!.trim() === 'Editar')!.click();
    await settle();
    setName('Hogar');
    btn('Guardar cambios').click();
    await settle();
    expect(api.update).toHaveBeenCalledWith(1, { name: 'Hogar', place: { label: casa.label, lon: casa.lon, lat: casa.lat } });
  });

  it('«Editar» lleva el foco al campo Nombre y borrar al título de la sección', async () => {
    setup([casa, { ...casa, id: 2, name: 'Trabajo' }]);
    const { el, btn, settle } = await render();
    [...el.querySelector('li')!.querySelectorAll('button')].find((b) => b.textContent!.trim() === 'Editar')!.click();
    await settle();
    await new Promise((r) => setTimeout(r));
    expect(document.activeElement).toBe(el.querySelector('#lugar-nombre'));
    [...el.querySelector('li')!.querySelectorAll('button')].find((b) => b.textContent!.trim() === 'Borrar')!.click();
    await settle();
    btn('Sí, borrar').click();
    await settle();
    expect(document.activeElement).toBe(el.querySelector('h2#mis-lugares'));
  });

  it('borrar pide confirmación', async () => {
    const api = setup([casa]);
    const { el, btn, settle } = await render();
    [...el.querySelector('li')!.querySelectorAll('button')].find((b) => b.textContent!.trim() === 'Borrar')!.click();
    await settle();
    expect(el.querySelector('dialog')!.textContent).toContain('¿Borrar «Casa»?');
    btn('Sí, borrar').click();
    await settle();
    expect(api.remove).toHaveBeenCalledWith(1);
  });

  it('con 10 lugares no deja añadir más', async () => {
    setup(Array.from({ length: 10 }, (_, i) => ({ ...casa, id: i + 1, name: `L${i}` })));
    const { el } = await render();
    expect(el.textContent).toContain('Has llegado al máximo de 10 lugares.');
    expect(el.querySelector('#lugar-nombre')).toBeNull();
  });

  it('si falla la carga lo dice y no ofrece el formulario', async () => {
    const api = setup([]);
    api.failed.set(true);
    const { el } = await render();
    expect(el.querySelector('[role="alert"]')!.textContent).toContain('No se han podido cargar tus lugares.');
    expect(el.textContent).not.toContain('Todavía no tienes lugares guardados');
    expect(el.querySelector('#lugar-nombre')).toBeNull();
  });

  it('el campo Dirección no ofrece los lugares guardados', async () => {
    setup([casa]);
    const { el } = await render();
    const auto = el.querySelector('app-place-autocomplete')!;
    auto.querySelector<HTMLInputElement>('input')!.dispatchEvent(new Event('focus'));
    expect(auto.querySelector('.za-suggest-heading')).toBeNull();
  });

  it('mientras carga muestra el esqueleto', async () => {
    setup(null);
    const { el } = await render();
    expect(el.querySelector('app-skeleton-list')).not.toBeNull();
  });
});
