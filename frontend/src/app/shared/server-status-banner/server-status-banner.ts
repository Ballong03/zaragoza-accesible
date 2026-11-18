import { Component, inject } from '@angular/core';
import { ServerStatusService } from '../../core/api/server-status.service';

@Component({
  selector: 'app-server-status-banner',
  template: `
    <div role="status" aria-live="polite">
      @switch (status.status()) {
        @case ('waking') {
          <div class="alert alert-info rounded-0 mb-0 text-center">
            Despertando el servidor, puede tardar hasta un minuto…
          </div>
        }
        @case ('down') {
          <div class="alert alert-warning rounded-0 mb-0 text-center">
            No se puede conectar con el servidor. Inténtalo de nuevo en unos minutos.
          </div>
        }
      }
    </div>
  `,
})
export class ServerStatusBanner {
  protected readonly status = inject(ServerStatusService);
}
