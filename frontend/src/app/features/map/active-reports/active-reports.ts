import { Component, computed, input } from '@angular/core';
import type { OfficialWork } from '../../../core/official/official.models';
import { formatDate } from '../../../core/reports/report-format';
import type { PublicReport } from '../../../core/reports/reports.models';

/** Alternativa en texto a la capa de avisos del mapa (§9: el mapa nunca es la única vía). */
@Component({
  selector: 'app-active-reports',
  template: `
    <details class="mt-3" open>
      <summary class="fw-semibold">Avisos activos en el mapa ({{ total() }})</summary>
      @if (total() === 0) {
        <p class="mt-2 mb-0 text-body-secondary">No hay avisos activos.</p>
      } @else {
        <ul class="list-group mt-2">
          @for (r of reports(); track r.id) {
            <li class="list-group-item">
              <span aria-hidden="true">{{ r.type.icon }}</span> <strong>{{ r.type.name }}</strong>:
              {{ r.description }}
              @if (r.expectedEndDate) {
                <span class="text-body-secondary small d-block">Fin previsto: {{ formatDate(r.expectedEndDate) }}</span>
              }
            </li>
          }
          @for (w of officialWorks(); track w.id) {
            <li class="list-group-item">
              <span class="za-pill za-pill--ebro me-1">Ayuntamiento</span>
              <span aria-hidden="true">{{ w.type.icon }}</span> <strong>{{ w.address || w.title }}</strong>:
              {{ w.description }}
              @if (w.expectedEndDate) {
                <span class="text-body-secondary small d-block">Fin previsto: {{ formatDate(w.expectedEndDate) }}</span>
              }
            </li>
          }
        </ul>
      }
    </details>
  `,
  styles: `summary { min-height: 44px; display: flex; align-items: center; cursor: pointer; }`,
})
export class ActiveReportsList {
  readonly reports = input.required<PublicReport[]>();
  /** Obras del Ayuntamiento: avisos oficiales que también se esquivan. */
  readonly officialWorks = input<OfficialWork[]>([]);
  protected readonly total = computed(() => this.reports().length + this.officialWorks().length);
  protected readonly formatDate = formatDate;
}
