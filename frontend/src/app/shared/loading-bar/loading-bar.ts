import { Component, inject } from '@angular/core';
import { LoadingService } from '../../core/api/loading';

/** Franja dorada fina bajo la cabecera mientras hay peticiones sin animación propia. */
@Component({
  selector: 'app-loading-bar',
  template: `
    @if (loading.active()) {
      <div class="za-loading-bar" aria-hidden="true"><i></i></div>
    }
  `,
})
export class LoadingBar {
  protected readonly loading = inject(LoadingService);
}
