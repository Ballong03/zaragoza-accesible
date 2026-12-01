import { Component, computed, DestroyRef, effect, inject, input, model, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, debounceTime, map, of, Subject, switchMap } from 'rxjs';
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

  private readonly api = inject(RoutingApiService);
  private readonly queries = new Subject<string>();

  protected readonly text = signal('');
  /** Texto del último lugar elegido que se ha mostrado en el campo. */
  private shownLabel: string | null = null;
  /** null = lista cerrada; [] = búsqueda sin resultados. */
  protected readonly results = signal<Place[] | null>(null);
  protected readonly activeIndex = signal(-1);
  protected readonly busy = signal(false);
  protected readonly failed = signal(false);
  protected readonly searchDown = SEARCH_DOWN;
  protected readonly open = computed(() => this.results() !== null);
  protected readonly listboxId = computed(() => `${this.inputId()}-listbox`);
  protected readonly announcement = computed(() => {
    const r = this.results();
    if (r === null) return '';
    if (r.length === 0) return this.failed() ? SEARCH_DOWN : 'Sin resultados';
    return `${r.length} sugerencias disponibles`;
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
        this.activeIndex.set(-1);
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
    if (this.value()) this.value.set(null);
    if (text.trim().length < MIN_CHARS) this.close();
    this.queries.next(text);
  }

  protected onKeydown(event: KeyboardEvent): void {
    const places = this.results();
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
      // Con sugerencias a la vista, Enter elige (la marcada o la primera) en vez de enviar el formulario.
      event.preventDefault();
      this.choose(places[Math.max(0, this.activeIndex())]!);
    }
  }

  protected choose(place: Place): void {
    this.text.set(place.label);
    this.value.set(place);
    this.close();
  }

  protected close(): void {
    this.results.set(null);
    this.activeIndex.set(-1);
  }
}
