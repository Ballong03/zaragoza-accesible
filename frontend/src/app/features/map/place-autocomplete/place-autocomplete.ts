import { Component, computed, DestroyRef, effect, inject, input, model, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, debounceTime, map, of, Subject, switchMap } from 'rxjs';
import { SavedPlacesService, type SavedPlace } from '../../../core/places/saved-places.service';
import { RoutingApiService } from '../../../core/routing/routing-api.service';
import type { Place } from '../../../core/routing/routing.models';

const MIN_CHARS = 3;
const DEBOUNCE_MS = 300;
const SEARCH_DOWN =
  'El buscador no está disponible ahora. Puedes marcar el punto en el mapa o intentarlo en un momento.';

/** Combobox accesible (patrón ARIA 1.2) para buscar lugares de Zaragoza. */
@Component({
  selector: 'app-place-autocomplete',
  templateUrl: './place-autocomplete.html',
  styleUrl: './place-autocomplete.scss',
})
export class PlaceAutocomplete {
  readonly label = input.required<string>();
  readonly inputId = input.required<string>();
  readonly value = model<Place | null>(null);
  /** Para mostrar un error del formulario que contiene el campo. */
  readonly invalid = input(false);
  readonly describedBy = input<string | null>(null);
  /** Ofrecer los lugares guardados (solo en Origen y Destino del formulario de ruta). */
  readonly showSaved = input(false);
  /** Cada vez que se escribe en el campo (para quitar un error que ya no aplica). */
  readonly typed = output<void>();

  private readonly api = inject(RoutingApiService);
  private readonly queries = new Subject<string>();

  protected readonly text = signal('');
  /** Texto del último lugar elegido que se ha mostrado en el campo. */
  private shownLabel: string | null = null;
  /** El foco vuelve al campo desde la ✕: no se abre la lista. */
  private skipFocusOpen = false;
  /** null = lista cerrada; [] = búsqueda sin resultados. */
  protected readonly results = signal<Place[] | null>(null);
  protected readonly activeIndex = signal(-1);
  protected readonly busy = signal(false);
  protected readonly failed = signal(false);
  protected readonly searchDown = SEARCH_DOWN;
  private readonly saved = inject(SavedPlacesService);
  /** Se enseñan los lugares guardados (al enfocar el campo o mientras se escribe). */
  private readonly savedShown = signal(false);
  /** Lugares guardados cuyo nombre contiene el texto (sin acentos ni mayúsculas); todos si está vacío. */
  protected readonly savedMatches = computed(() => {
    if (!this.showSaved() || !this.savedShown()) return [];
    const q = normalize(this.text());
    return this.saved.places().filter((p) => !q || normalize(p.name).includes(q));
  });
  /** Opciones de la lista, en orden: primero los lugares guardados y luego las calles. */
  protected readonly options = computed<Place[]>(() => [
    ...this.savedMatches().map(savedToPlace),
    ...(this.results() ?? []),
  ]);
  protected readonly open = computed(() => this.results() !== null || this.savedMatches().length > 0);
  protected readonly listboxId = computed(() => `${this.inputId()}-listbox`);
  protected readonly announcement = computed(() => {
    const n = this.options().length;
    if (!this.open()) return '';
    if (n === 0) return this.failed() ? SEARCH_DOWN : 'Sin resultados';
    // Si fallan las calles pero hay lugares guardados, también se dice que el buscador falla.
    return this.failed() ? `${n} sugerencias disponibles. ${SEARCH_DOWN}` : `${n} sugerencias disponibles`;
  });

  constructor() {
    this.queries
      .pipe(
        map((q) => q.trim()),
        debounceTime(DEBOUNCE_MS),
        switchMap((q) => {
          if (q.length < MIN_CHARS) return of(null);
          this.busy.set(true);
          return this.api.geocode(q).pipe(catchError(() => of('error' as const)));
        }),
        takeUntilDestroyed(inject(DestroyRef)),
      )
      .subscribe((places) => {
        this.busy.set(false);
        this.failed.set(places === 'error');
        this.results.set(places === 'error' ? [] : places);
        // Si la opción marcada era un lugar guardado, sigue en su sitio: no se pierde.
        if (this.activeIndex() >= this.savedMatches().length) this.activeIndex.set(-1);
      });

    // Si el valor cambia desde fuera (p. ej. elegido en el mapa), se refleja en el campo.
    // Si se vacía desde fuera (p. ej. al intercambiar origen y destino), se borra el texto del
    // lugar que mostraba, pero no lo que la persona esté escribiendo.
    effect(() => {
      const v = this.value();
      if (v) {
        if (v.label !== untracked(this.text)) this.text.set(v.label);
        this.shownLabel = v.label;
      } else if (this.shownLabel !== null && untracked(this.text) === this.shownLabel) {
        this.text.set('');
        this.shownLabel = null;
      }
    });
  }

  protected optionId(i: number): string {
    return `${this.inputId()}-opt-${i}`;
  }

  protected onInput(event: Event): void {
    const text = (event.target as HTMLInputElement).value;
    this.text.set(text);
    this.typed.emit();
    if (this.value()) this.value.set(null);
    this.savedShown.set(true);
    this.activeIndex.set(-1);
    if (text.trim().length < MIN_CHARS) this.results.set(null);
    this.queries.next(text);
  }

  /** Con el campo vacío, enfocarlo enseña los lugares guardados. */
  protected onFocus(): void {
    if (this.skipFocusOpen) return;
    if (!this.text().trim()) this.savedShown.set(true);
  }

  protected onKeydown(event: KeyboardEvent): void {
    const places = this.options();
    if (event.key === 'Escape') {
      if (this.open()) event.preventDefault();
      this.close();
      return;
    }
    if (!places || places.length === 0) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      this.activeIndex.update((i) => (i + 1) % places.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      this.activeIndex.update((i) => (i <= 0 ? places.length - 1 : i - 1));
    } else if (event.key === 'Enter') {
      // Con el campo vacío y nada marcado, Enter envía el formulario (no rellena un lugar guardado).
      if (this.activeIndex() < 0 && !this.text().trim()) return;
      // Con sugerencias a la vista, Enter elige (la marcada o la primera) en vez de enviar el formulario.
      event.preventDefault();
      this.choose(places[Math.max(0, this.activeIndex())]!);
    }
  }

  /** La ✕ del campo: lo vacía y deja el foco en él para escribir otra dirección. */
  protected clear(field: HTMLInputElement): void {
    this.text.set('');
    this.value.set(null);
    this.shownLabel = null;
    this.activeIndex.set(-1);
    // Cancela la búsqueda que esté en camino: si no, su respuesta volvería a abrir la lista.
    this.queries.next('');
    this.close();
    // Igual con ratón que con teclado: al volver el foco no se abre la lista de lugares guardados.
    this.skipFocusOpen = true;
    field.focus();
    this.skipFocusOpen = false;
  }

  protected choose(place: Place): void {
    this.text.set(place.label);
    this.value.set(place);
    this.close();
  }

  protected close(): void {
    this.results.set(null);
    this.savedShown.set(false);
    this.activeIndex.set(-1);
  }
}

/** Minúsculas y sin acentos, para buscar «medico» y encontrar «Médico». */
function normalize(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

const savedToPlace = (p: SavedPlace): Place => ({ label: `${p.name} — ${p.label}`, lon: p.lon, lat: p.lat });
