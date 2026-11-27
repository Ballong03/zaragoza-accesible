import { SkeletonList } from '../../../shared/skeleton-list/skeleton-list';
import { Component, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { apiErrorMessage } from '../../../core/api/api-error';
import { formatDate } from '../../../core/reports/report-format';
import { ReportsApiService } from '../../../core/reports/reports-api.service';
import { STATUS_LABEL, type PublicReport } from '../../../core/reports/reports.models';

@Component({
  selector: 'app-my-reports',
  imports: [SkeletonList, RouterLink],
  template: `
    <section class="za-card p-3 p-md-4 mt-4" aria-labelledby="mis-avisos">
      <h2 id="mis-avisos" class="h4">Mis avisos</h2>
      @if (error(); as msg) {
        <div class="alert alert-danger" role="alert">{{ msg }}</div>
      } @else if (reports() === null) {
        <app-skeleton-list />
      } @else if (reports()!.length === 0) {
        <p class="mb-2">Todavía no has enviado ningún aviso.</p>
        <a class="btn btn-primary" routerLink="/avisar">Avisar de un problema</a>
      } @else {
        <ul class="list-unstyled mb-0">
          @for (r of reports(); track r.id) {
            <li class="d-flex gap-3 align-items-start py-3 border-bottom za-report-item">
              @if (photos()[r.id]; as src) {
                <img [src]="src" [alt]="'Foto del aviso: ' + r.type.name" width="96" height="72" class="rounded object-fit-cover" />
              }
              <div>
                <span aria-hidden="true">{{ r.type.icon }}</span> <strong>{{ r.type.name }}</strong>
                <span class="text-body-secondary small">· {{ formatDate(r.createdAt) }}</span>
                <span class="za-pill ms-2" [class]="'za-pill ' + pillClass[r.status]">{{ statusLabel[r.status] }}</span>
                <p class="mb-0 mt-1">{{ r.description }}</p>
              </div>
            </li>
          }
        </ul>
      }
    </section>
  `,
})
export class MyReports implements OnInit, OnDestroy {
  private readonly api = inject(ReportsApiService);
  protected readonly reports = signal<PublicReport[] | null>(null);
  protected readonly photos = signal<Record<string, string>>({});
  protected readonly error = signal<string | null>(null);
  protected readonly statusLabel = STATUS_LABEL;
  protected readonly formatDate = formatDate;
  // Colores con contraste AA sobre su fondo; el estado también va en texto.
  protected readonly pillClass = { pendiente: 'za-pill--neutro', aceptado: 'za-pill--ebro', resuelto: 'za-pill--verde' };

  async ngOnInit(): Promise<void> {
    try {
      const reports = await this.api.mine();
      this.reports.set(reports);
      for (const r of reports.filter((x) => x.hasPhoto)) {
        this.api
          .photoBlobUrl(r.id)
          .then((url) => this.photos.update((p) => ({ ...p, [r.id]: url })))
          .catch(() => undefined);
      }
    } catch (err) {
      this.error.set(apiErrorMessage(err));
    }
  }

  ngOnDestroy(): void {
    for (const url of Object.values(this.photos())) URL.revokeObjectURL(url);
  }
}
