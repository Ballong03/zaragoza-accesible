import { Component, computed, ElementRef, inject, signal, viewChildren } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { OfficialWorksService } from '../../core/official/official-works.service';
import type { OfficialWork } from '../../core/official/official.models';
import { formatDate } from '../../core/reports/report-format';
import { ReportsApiService } from '../../core/reports/reports-api.service';
import type { PublicReport } from '../../core/reports/reports.models';
import { SkeletonList } from '../../shared/skeleton-list/skeleton-list';
import { ChoiceGroup, type ChoiceOption } from '../../shared/choice-group/choice-group';
import { LastRouteService } from '../../core/routing/last-route.service';
import { formatDistance } from '../map/route-result/route-format';

type Tab = 'usuarios' | 'ayuntamiento';
const TABS: Tab[] = ['usuarios', 'ayuntamiento'];

/** Estado de una lista: cargando (null), con datos, o con error. */
type Load<T> = { status: 'loading' } | { status: 'ok'; items: T[] } | { status: 'error' };

type Filter = 'todos' | 'cerca' | 'ruta';
const FILTERS: ChoiceOption[] = [
  { value: 'todos', label: 'Todos' },
  { value: 'cerca', label: 'Cerca de mí' },
  { value: 'ruta', label: 'En mi ruta' },
];
/** «Cerca de mí»: a menos de 1 km, del más cercano al más lejano. */
export const NEAR_M = 1000;

interface Point { lon: number; lat: number }
/** Distancia aproximada en metros (equirectangular: sobra para una ciudad). */
export function metersBetween(a: Point, b: Point): number {
  const r = 6_371_000;
  const toRad = Math.PI / 180;
  const x = (b.lon - a.lon) * toRad * Math.cos(((a.lat + b.lat) / 2) * toRad);
  const y = (b.lat - a.lat) * toRad;
  return Math.sqrt(x * x + y * y) * r;
}

/** Avisos activos en texto: los de usuarios y los del Ayuntamiento, en dos pestañas. */
@Component({
  selector: 'app-alerts-page',
  imports: [RouterLink, SkeletonList, ChoiceGroup],
  host: { class: 'd-block za-page-narrow' },
  template: `
    <h1>Avisos</h1>
    <p class="text-body-secondary">
      Avisos activos en Zaragoza: los que envían los vecinos, ya revisados, y las obras y cortes que publica el Ayuntamiento.
    </p>

    <div role="tablist" aria-label="Origen de los avisos" class="za-source-tabs">
      @for (t of tabs; track t) {
        <button #tab type="button" role="tab" class="za-source-tabs__tab" [id]="'tab-' + t" [attr.aria-controls]="active() === t ? 'panel-' + t : null"
                [attr.aria-selected]="active() === t" [attr.tabindex]="active() === t ? 0 : -1"
                (click)="select(t)" (keydown)="onTabKey($event)">
          {{ name(t) }}
          @if (count(t); as n) {
            <span class="za-source-tabs__count" aria-hidden="true">{{ n.value }}</span>
            <span class="visually-hidden">({{ n.value }})</span>
          }
        </button>
      }
    </div>

    <section role="tabpanel" class="za-card p-3 p-md-4" [id]="'panel-' + active()" [attr.aria-labelledby]="'tab-' + active()">
      <app-choice-group class="d-block mb-3" legend="Mostrar" name="filtro-avisos" [options]="filters"
                        [value]="filter()" (valueChange)="setFilter($any($event))" />
      <!-- Una sola región viva, siempre en la página: los lectores no anuncian una que aparece ya con texto. -->
      <p role="status" [class.mb-3]="!!filterMessage()" [class.visually-hidden]="!filterMessage()">{{ statusText() }}</p>
      @if (filter() === 'cerca' && (here() === null || here() === 'error')) {
        <button type="button" class="btn btn-outline-primary mb-3" (click)="locate()">Usar mi ubicación</button>
      }
      @if (filter() === 'ruta' && !lastRoute()) {
        <p class="mb-3"><a routerLink="/">Calcular una ruta</a></p>
      }
      @if (active() === 'usuarios') {
        @switch (reports().status) {
          @case ('loading') { <app-skeleton-list /> }
          @case ('error') { <p class="mb-0" role="alert">No se han podido cargar los avisos.</p> }
          @default {
            @if (reportItems().length === 0) {
              @if (filter() === 'todos') {
                <p>No hay avisos de vecinos activos. Si ves un problema en la calle, avísanos: ayudará a otras personas.</p>
                <a class="btn btn-outline-primary" routerLink="/avisar">Sé el primero en avisar</a>
              } @else if (!filterMessage()) {
                <p class="mb-0">No hay avisos de vecinos {{ filter() === 'cerca' ? 'a menos de 1 km de ti' : 'en tu ruta' }}.</p>
              }
            } @else {
              <ul class="list-unstyled mb-0 za-alerts">
                @for (r of reportItems(); track r.id) {
                  <li class="za-alerts__item">
                    <p class="mb-1">
                      <span aria-hidden="true">{{ r.type.icon }}</span> <strong>{{ r.type.name }}</strong>:
                      {{ r.description }}
                    </p>
                    @if (distanceTo(r); as d) { <p class="small text-body-secondary mb-1">A {{ d }} de ti</p> }
                    @if (r.expectedEndDate) {
                      <p class="small text-body-secondary mb-1">Fin previsto: {{ formatDate(r.expectedEndDate) }}</p>
                    }
                    <a routerLink="/" [queryParams]="{ lon: r.lon, lat: r.lat }"
                       [attr.aria-label]="'Ver en el mapa: ' + r.type.name + ' — ' + short(r.description)">Ver en el mapa</a>
                  </li>
                }
              </ul>
            }
          }
        }
      } @else {
        @switch (works().status) {
          @case ('loading') { <app-skeleton-list /> }
          @case ('error') { <p class="mb-0" role="alert">No se han podido cargar los avisos del Ayuntamiento.</p> }
          @default {
            @if (workItems().length === 0) {
              @if (filter() === 'todos') {
                <p class="mb-0">No hay avisos del Ayuntamiento activos.</p>
              } @else if (!filterMessage()) {
                <p class="mb-0">No hay obras ni cortes {{ filter() === 'cerca' ? 'a menos de 1 km de ti' : 'en tu ruta' }}.</p>
              }
            } @else {
              <ul class="list-unstyled mb-0 za-alerts">
                @for (w of workItems(); track w.id) {
                  <li class="za-alerts__item">
                    <p class="mb-1">
                      <span class="za-pill za-pill--ebro me-1">Ayuntamiento</span>
                      <span aria-hidden="true">{{ w.type.icon }}</span> <strong>{{ w.address || w.title }}</strong>:
                      {{ w.description }}
                    </p>
                    @if (distanceTo(w); as d) { <p class="small text-body-secondary mb-1">A {{ d }} de ti</p> }
                    @if (w.expectedEndDate) {
                      <p class="small text-body-secondary mb-1">Fin previsto: {{ formatDate(w.expectedEndDate) }}</p>
                    }
                    <a routerLink="/" [queryParams]="{ lon: w.lon, lat: w.lat }"
                       [attr.aria-label]="'Ver en el mapa: ' + (w.address || w.title)">Ver en el mapa</a>
                  </li>
                }
              </ul>
            }
          }
        }
      }
    </section>
  `,
})
export class AlertsPage {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly tabButtons = viewChildren<ElementRef<HTMLButtonElement>>('tab');

  protected readonly tabs = TABS;
  protected readonly formatDate = formatDate;
  protected readonly active = toSignal(
    this.route.queryParamMap.pipe(map((q): Tab => (q.get('ver') === 'ayuntamiento' ? 'ayuntamiento' : 'usuarios'))),
    { initialValue: 'usuarios' as Tab },
  );

  protected readonly reports = signal<Load<PublicReport>>({ status: 'loading' });
  protected readonly works = signal<Load<OfficialWork>>({ status: 'loading' });
  protected readonly filters = FILTERS;
  protected readonly filter = signal<Filter>('todos');
  /** Posición para «Cerca de mí»: null sin pedir, 'buscando', 'error' o el punto. */
  protected readonly here = signal<Point | 'buscando' | 'error' | null>(null);
  protected readonly lastRoute = inject(LastRouteService).route;

  /** Explica por qué el filtro no puede aplicarse todavía (o null si se puede). */
  protected readonly filterMessage = computed(() => {
    const f = this.filter();
    if (f === 'cerca') {
      const h = this.here();
      if (h === 'buscando') return 'Buscando tu ubicación…';
      if (h === null) return 'Pulsa «Usar mi ubicación» para ver los avisos a menos de 1 km de ti.';
      if (h === 'error') return 'No hemos podido saber dónde estás. Revisa el permiso de ubicación del navegador.';
    }
    if (f === 'ruta' && !this.lastRoute()) return 'Todavía no has calculado ninguna ruta.';
    return null;
  });

  protected readonly reportItems = computed(() => {
    const r = this.reports();
    return this.applyFilter(r.status === 'ok' ? r.items : [], new Set(this.lastRoute()?.nearbyReports.map((x) => x.id)));
  });
  protected readonly workItems = computed(() => {
    const w = this.works();
    return this.applyFilter(
      w.status === 'ok' ? w.items : [],
      new Set<string | number | undefined>((this.lastRoute()?.officialWorksOnRoute ?? []).map((x) => x.id)),
    );
  });
  /** Lo que dice la región viva: por qué no se puede filtrar aún, o cuántos quedan. Vacía con «Todos». */
  protected readonly statusText = computed(() =>
    this.filter() === 'todos' ? '' : (this.filterMessage() ?? this.filterSummary()),
  );
  /** Resumen para el lector al filtrar: cuántos quedan. */
  protected readonly filterSummary = computed(() => {
    const n = this.active() === 'usuarios' ? this.reportItems().length : this.workItems().length;
    return `${n} ${n === 1 ? 'aviso' : 'avisos'} ${this.filter() === 'cerca' ? 'a menos de 1 km de ti' : 'en tu ruta'}.`;
  });

  private applyFilter<T extends Point & { id: string | number }>(items: T[], onRoute: Set<string | number | undefined>): T[] {
    const f = this.filter();
    if (f === 'ruta') return this.lastRoute() ? items.filter((i) => onRoute.has(i.id)) : [];
    if (f === 'cerca') {
      const h = this.here();
      if (!h || typeof h === 'string') return [];
      return items
        .map((i) => ({ i, d: metersBetween(h, i) }))
        .filter((x) => x.d <= NEAR_M)
        .sort((a, b) => a.d - b.d)
        .map((x) => x.i);
    }
    return items;
  }

  protected distanceTo(p: Point): string | null {
    const h = this.here();
    if (this.filter() !== 'cerca' || !h || typeof h === 'string') return null;
    return formatDistance(metersBetween(h, p));
  }

  /**
   * Cambiar de opción no pide la ubicación (con las flechas se pasa por «Cerca de mí» sin querer, y el diálogo de
   * permiso sería un cambio de contexto inesperado): se pide con el botón «Usar mi ubicación».
   */
  protected setFilter(f: Filter): void {
    this.filter.set(f);
  }

  protected locate(): void {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      this.here.set('error');
      return;
    }
    this.here.set('buscando');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => this.here.set({ lon: coords.longitude, lat: coords.latitude }),
      () => this.here.set('error'),
      { timeout: 10_000, maximumAge: 60_000 },
    );
  }

  constructor() {
    inject(ReportsApiService)
      .active()
      .then((items) => this.reports.set({ status: 'ok', items }))
      .catch(() => this.reports.set({ status: 'error' }));
    inject(OfficialWorksService)
      .works()
      .then((items) => this.works.set({ status: 'ok', items }))
      .catch(() => this.works.set({ status: 'error' }));
  }

  /** Descripción recortada para el texto oculto de «Ver en el mapa». */
  protected short(text: string): string {
    return text.length > 60 ? text.slice(0, 59).trimEnd() + '…' : text;
  }

  protected name(t: Tab): string {
    return t === 'usuarios' ? 'De usuarios' : 'Del Ayuntamiento';
  }

  /** Total de la pestaña; null mientras carga o si ha fallado (sin un «0» engañoso). */
  protected count(t: Tab): { value: number } | null {
    const s = t === 'usuarios' ? this.reports() : this.works();
    if (s.status !== 'ok') return null;
    // Con un filtro aplicado, lo que se ve; si el filtro aún no puede aplicarse, el total.
    if (this.filter() === 'todos' || this.filterMessage()) return { value: s.items.length };
    return { value: (t === 'usuarios' ? this.reportItems() : this.workItems()).length };
  }

  protected select(t: Tab): void {
    void this.router.navigate([], { relativeTo: this.route, queryParams: { ver: t }, replaceUrl: true });
  }

  /** Patrón ARIA de pestañas: flechas, Inicio y Fin cambian de pestaña y mueven el foco. */
  protected onTabKey(e: KeyboardEvent): void {
    const i = TABS.indexOf(this.active());
    const next =
      e.key === 'ArrowRight' ? (i + 1) % TABS.length
      : e.key === 'ArrowLeft' ? (i - 1 + TABS.length) % TABS.length
      : e.key === 'Home' ? 0
      : e.key === 'End' ? TABS.length - 1
      : -1;
    if (next < 0) return;
    e.preventDefault();
    this.select(TABS[next]!);
    this.tabButtons()[next]?.nativeElement.focus();
  }
}
