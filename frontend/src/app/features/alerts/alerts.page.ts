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

type Tab = 'usuarios' | 'ayuntamiento';
const TABS: Tab[] = ['usuarios', 'ayuntamiento'];

/** Estado de una lista: cargando (null), con datos, o con error. */
type Load<T> = { status: 'loading' } | { status: 'ok'; items: T[] } | { status: 'error' };

/** Avisos activos en texto: los de usuarios y los del Ayuntamiento, en dos pestañas. */
@Component({
  selector: 'app-alerts-page',
  imports: [RouterLink, SkeletonList],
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
      @if (active() === 'usuarios') {
        @switch (reports().status) {
          @case ('loading') { <app-skeleton-list /> }
          @case ('error') { <p class="mb-0" role="alert">No se han podido cargar los avisos.</p> }
          @default {
            @if (reportItems().length === 0) {
              <p class="mb-0">No hay avisos de usuarios activos.</p>
            } @else {
              <ul class="list-unstyled mb-0 za-alerts">
                @for (r of reportItems(); track r.id) {
                  <li class="za-alerts__item">
                    <p class="mb-1">
                      <span aria-hidden="true">{{ r.type.icon }}</span> <strong>{{ r.type.name }}</strong>:
                      {{ r.description }}
                    </p>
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
              <p class="mb-0">No hay avisos del Ayuntamiento activos.</p>
            } @else {
              <ul class="list-unstyled mb-0 za-alerts">
                @for (w of workItems(); track w.id) {
                  <li class="za-alerts__item">
                    <p class="mb-1">
                      <span class="za-pill za-pill--ebro me-1">Ayuntamiento</span>
                      <span aria-hidden="true">{{ w.type.icon }}</span> <strong>{{ w.address || w.title }}</strong>:
                      {{ w.description }}
                    </p>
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
  protected readonly reportItems = computed(() => {
    const r = this.reports();
    return r.status === 'ok' ? r.items : [];
  });
  protected readonly workItems = computed(() => {
    const w = this.works();
    return w.status === 'ok' ? w.items : [];
  });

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
    return s.status === 'ok' ? { value: s.items.length } : null;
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
