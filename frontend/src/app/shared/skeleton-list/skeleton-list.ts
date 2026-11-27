import { Component, computed, input } from '@angular/core';

/** Filas grises con brillo mientras carga una lista (en lugar de «Cargando…»). */
@Component({
  selector: 'app-skeleton-list',
  template: `
    <div class="za-skeleton" aria-busy="true">
      <span class="visually-hidden">Cargando…</span>
      <div class="za-skeleton__rows" aria-hidden="true">
        @for (w of widths(); track $index) {
          <div class="za-skeleton__row">
            <span class="za-skeleton__bar" [style.width.%]="w"></span>
            <span class="za-skeleton__bar za-skeleton__bar--thin" [style.width.%]="w - 25"></span>
          </div>
        }
      </div>
    </div>
  `,
})
export class SkeletonList {
  readonly rows = input(3);
  protected readonly widths = computed(() =>
    Array.from({ length: this.rows() }, (_, i) => [85, 70, 78][i % 3]!),
  );
}
