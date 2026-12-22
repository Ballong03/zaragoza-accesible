import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { SavedPlacesService } from '../../../core/places/saved-places.service';
import { RoutingApiService } from '../../../core/routing/routing-api.service';
import type { Place } from '../../../core/routing/routing.models';
import { PlaceAutocomplete } from './place-autocomplete';

@Component({
  imports: [PlaceAutocomplete],
  template: `<app-place-autocomplete label="Origen" inputId="origen" [showSaved]="showSaved()" [(value)]="value" />`,
})
class Host {
  value = signal<Place | null>(null);
  showSaved = signal(true);
}

const aljaferia: Place = { label: 'Palacio de la Aljafería', lon: -0.8967, lat: 41.6565 };
const parque: Place = { label: 'Parque de la Aljafería', lon: -0.897, lat: 41.657 };

describe('PlaceAutocomplete', () => {
  let queries: { q: string; out: Subject<Place[]> }[];
  const saved = signal<{ id: number; name: string; label: string; lon: number; lat: number }[]>([]);

  beforeEach(() => {
    saved.set([]);
    vi.useFakeTimers();
    queries = [];
    TestBed.configureTestingModule({
      imports: [Host],
      providers: [
        {
          provide: RoutingApiService,
          useValue: {
            geocode: (q: string) => {
              const out = new Subject<Place[]>();
              queries.push({ q, out });
              return out;
            },
          },
        },
        { provide: SavedPlacesService, useValue: { places: saved, load: () => Promise.resolve() } },
      ],
    });
  });
  afterEach(() => vi.useRealTimers());

  function render() {
    const f = TestBed.createComponent(Host);
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    const input = el.querySelector<HTMLInputElement>('input#origen')!;
    const type = (text: string) => {
      input.value = text;
      input.dispatchEvent(new Event('input'));
      f.detectChanges();
    };
    const key = (k: string) => {
      const ev = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true });
      input.dispatchEvent(ev);
      f.detectChanges();
      return ev;
    };
    const options = () => [...el.querySelectorAll('[role="option"]')].map((o) => o.textContent!.replace(/\s+/g, ' ').trim());
    return { f, el, input, type, key, options };
  }

  it('la ✕ cancela la búsqueda en camino: su respuesta no vuelve a abrir la lista', async () => {
    const { f, el, input, type } = render();
    type('Aljaf');
    await vi.advanceTimersByTimeAsync(300);
    el.querySelector<HTMLButtonElement>('button[aria-label="Borrar Origen"]')!.click();
    f.detectChanges();
    queries[0]?.out.next([aljaferia]);
    await vi.advanceTimersByTimeAsync(300);
    f.detectChanges();
    expect(input.getAttribute('aria-expanded')).toBe('false');
  });

  it('con lugares guardados, la ✕ no abre la lista al devolver el foco', () => {
    saved.set([{ id: 1, name: 'Casa', label: 'Calle Mayor', lon: -0.88, lat: 41.65 }]);
    const { f, el, input, type } = render();
    type('Cas');
    input.blur();
    f.detectChanges();
    el.querySelector<HTMLButtonElement>('button[aria-label="Borrar Origen"]')!.click();
    f.detectChanges();
    expect(document.activeElement).toBe(input);
    expect(input.getAttribute('aria-expanded')).toBe('false');
  });

  it('la ✕ borra el texto y el lugar, cierra la lista y deja el foco en el campo', async () => {
    const { f, el, input, type } = render();
    expect(el.querySelector('button[aria-label="Borrar Origen"]')).toBeNull();
    f.componentInstance.value.set(aljaferia);
    f.detectChanges();
    type('Aljaf');
    await vi.advanceTimersByTimeAsync(300);
    queries[0]!.out.next([aljaferia, parque]);
    f.detectChanges();
    const clear = el.querySelector<HTMLButtonElement>('button[aria-label="Borrar Origen"]')!;
    expect(clear.type).toBe('button');
    clear.click();
    f.detectChanges();
    expect(input.value).toBe('');
    expect(f.componentInstance.value()).toBeNull();
    expect(input.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(input);
    expect(el.querySelector('button[aria-label="Borrar Origen"]')).toBeNull();
  });

  it('tiene label asociado y el patrón combobox', () => {
    const { el, input } = render();
    expect(el.querySelector('label[for="origen"]')?.textContent).toContain('Origen');
    expect(input.getAttribute('role')).toBe('combobox');
    expect(input.getAttribute('aria-autocomplete')).toBe('list');
    expect(input.getAttribute('aria-expanded')).toBe('false');
    expect(el.querySelector(`#${input.getAttribute('aria-controls')}`)?.getAttribute('role')).toBe('listbox');
  });

  it('no busca con menos de 3 caracteres y espera 300 ms antes de buscar', () => {
    const { type } = render();
    type('Al');
    vi.advanceTimersByTime(1000);
    expect(queries).toHaveLength(0);
    type('Alja');
    vi.advanceTimersByTime(299);
    expect(queries).toHaveLength(0);
    vi.advanceTimersByTime(1);
    expect(queries.map((q) => q.q)).toEqual(['Alja']);
  });

  it('una respuesta antigua no sustituye a la más reciente', () => {
    const { f, el, type } = render();
    type('Alja');
    vi.advanceTimersByTime(300);
    type('Aljaf');
    vi.advanceTimersByTime(300);
    queries[1]!.out.next([parque]);
    queries[0]!.out.next([aljaferia]);
    f.detectChanges();
    const options = [...el.querySelectorAll('[role="option"]')].map((o) => o.textContent?.trim());
    expect(options).toEqual(['Parque de la Aljafería']);
  });

  it('↓ y Enter eligen la opción, emiten value y cierran la lista', () => {
    const { f, el, input, type, key } = render();
    type('Aljaf');
    vi.advanceTimersByTime(300);
    queries[0]!.out.next([aljaferia, parque]);
    f.detectChanges();
    expect(input.getAttribute('aria-expanded')).toBe('true');
    key('ArrowDown');
    key('ArrowDown');
    const active = input.getAttribute('aria-activedescendant')!;
    expect(el.querySelector(`#${active}`)?.textContent).toContain('Parque');
    expect(el.querySelector(`#${active}`)?.getAttribute('aria-selected')).toBe('true');
    key('Enter');
    expect(f.componentInstance.value()).toEqual(parque);
    expect(input.value).toBe('Parque de la Aljafería');
    expect(input.getAttribute('aria-expanded')).toBe('false');
  });

  it('Escape cierra la lista sin cambiar value', () => {
    const { f, input, type, key } = render();
    type('Aljaf');
    vi.advanceTimersByTime(300);
    queries[0]!.out.next([aljaferia]);
    f.detectChanges();
    key('Escape');
    expect(input.getAttribute('aria-expanded')).toBe('false');
    expect(f.componentInstance.value()).toBeNull();
  });

  it('anuncia "N sugerencias disponibles" y "Sin resultados"', () => {
    const { f, el, type } = render();
    type('Aljaf');
    vi.advanceTimersByTime(300);
    queries[0]!.out.next([aljaferia, parque]);
    f.detectChanges();
    expect(el.querySelector('[aria-live="polite"]')?.textContent).toContain('2 sugerencias disponibles');
    type('Xyzzy');
    vi.advanceTimersByTime(300);
    queries[1]!.out.next([]);
    f.detectChanges();
    expect(el.querySelector('[role="option"][aria-disabled="true"]')?.textContent).toContain('Sin resultados');
  });

  it('al escribir de nuevo tras elegir, value vuelve a null', () => {
    const { f, type, key } = render();
    type('Aljaf');
    vi.advanceTimersByTime(300);
    queries[0]!.out.next([aljaferia]);
    f.detectChanges();
    key('ArrowDown');
    key('Enter');
    type('Otra cosa');
    expect(f.componentInstance.value()).toBeNull();
  });

  it('si el buscador falla, lo dice en vez de "Sin resultados"', () => {
    const { f, el, type } = render();
    type('Aljaf');
    vi.advanceTimersByTime(300);
    queries[0]!.out.error(new Error('503'));
    f.detectChanges();
    const msg = 'El buscador no está disponible ahora. Puedes marcar el punto en el mapa o intentarlo en un momento.';
    expect(el.querySelector('[role="option"][aria-disabled="true"]')?.textContent).toContain(msg);
    expect(el.querySelector('[aria-live="polite"]')?.textContent).toContain(msg);
    expect(el.textContent).not.toContain('Sin resultados');
  });

  it('Enter con sugerencias pero sin ninguna marcada elige la primera y no envía el formulario', () => {
    const { f, input, type, key } = render();
    type('Aljaf');
    vi.advanceTimersByTime(300);
    queries[0]!.out.next([aljaferia, parque]);
    f.detectChanges();
    const ev = key('Enter');
    expect(ev.defaultPrevented).toBe(true);
    expect(f.componentInstance.value()).toEqual(aljaferia);
    expect(input.getAttribute('aria-expanded')).toBe('false');
  });

  describe('con lugares guardados', () => {
    const casa = { id: 1, name: 'Casa', label: 'Calle Alfonso I, 10', lon: -0.88, lat: 41.65 };
    const medico = { id: 2, name: 'Médico', label: 'Centro de salud Delicias', lon: -0.9, lat: 41.64 };

    it('al enfocar vacío con lugares abre «Tus lugares» con ellos', () => {
      saved.set([casa, medico]);
      const { el, input, f, options } = render();
      input.dispatchEvent(new Event('focus'));
      f.detectChanges();
      expect(input.getAttribute('aria-expanded')).toBe('true');
      expect(el.querySelector('.za-suggest-heading')?.textContent?.trim()).toBe('Tus lugares');
      expect(options()[0]).toContain('Casa — Calle Alfonso I, 10');
      expect(options()).toHaveLength(2);
    });

    it('al escribir, los lugares que coinciden (sin acentos ni mayúsculas) van antes que las calles', () => {
      saved.set([casa, medico]);
      const { f, type, options } = render();
      type('MEDICO');
      vi.advanceTimersByTime(300);
      queries[0]!.out.next([aljaferia]);
      f.detectChanges();
      const o = options();
      expect(o[0]).toContain('Médico — Centro de salud Delicias');
      expect(o[1]).toContain('Palacio de la Aljafería');
      expect(o).toHaveLength(2);
    });

    it('elegir un lugar pone «Casa — dirección» y su posición', () => {
      saved.set([casa]);
      const { f, input, key } = render();
      input.dispatchEvent(new Event('focus'));
      f.detectChanges();
      key('ArrowDown');
      key('Enter');
      expect(f.componentInstance.value()).toEqual({ label: 'Casa — Calle Alfonso I, 10', lon: -0.88, lat: 41.65 });
      expect(input.value).toBe('Casa — Calle Alfonso I, 10');
    });

    it('sin showSaved (p. ej. la dirección de «Mis lugares») no enseña los lugares guardados', () => {
      saved.set([casa]);
      const { f, input } = render();
      f.componentInstance.showSaved.set(false);
      f.detectChanges();
      input.dispatchEvent(new Event('focus'));
      f.detectChanges();
      expect(input.getAttribute('aria-expanded')).toBe('false');
    });

    it('Enter con el campo vacío y ninguna opción marcada no elige un lugar (deja enviar el formulario)', () => {
      saved.set([casa]);
      const { f, input, key } = render();
      input.dispatchEvent(new Event('focus'));
      f.detectChanges();
      const ev = key('Enter');
      expect(ev.defaultPrevented).toBe(false);
      expect(f.componentInstance.value()).toBeNull();
    });

    it('la opción marcada con las flechas se conserva al llegar las calles', () => {
      saved.set([casa]);
      const { f, type, key, input } = render();
      type('casa');
      key('ArrowDown');
      expect(input.getAttribute('aria-activedescendant')).toBe('origen-opt-0');
      vi.advanceTimersByTime(300);
      queries[0]!.out.next([aljaferia]);
      f.detectChanges();
      expect(input.getAttribute('aria-activedescendant')).toBe('origen-opt-0');
    });

    it('si el buscador de calles falla con lugares a la vista, la lista lo dice', () => {
      saved.set([casa]);
      const { f, el, type } = render();
      type('casa');
      vi.advanceTimersByTime(300);
      queries[0]!.out.error(new Error('caído'));
      f.detectChanges();
      expect(el.querySelector('[role="listbox"]')!.textContent).toContain('El buscador no está disponible ahora');
      expect(el.querySelector('[aria-live="polite"]')!.textContent).toContain('El buscador no está disponible ahora');
    });

    it('sin lugares, enfocar no abre nada', () => {
      const { f, input } = render();
      input.dispatchEvent(new Event('focus'));
      f.detectChanges();
      expect(input.getAttribute('aria-expanded')).toBe('false');
    });

    it('si el buscador falla, los lugares siguen', () => {
      saved.set([casa]);
      const { f, type, options } = render();
      type('casa');
      vi.advanceTimersByTime(300);
      queries[0]!.out.error(new Error('caído'));
      f.detectChanges();
      expect(options()[0]).toContain('Casa — Calle Alfonso I, 10');
    });
  });
});
