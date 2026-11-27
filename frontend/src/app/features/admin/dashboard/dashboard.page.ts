import { Spinner } from '../../../shared/spinner/spinner';
import { Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AdminApiService } from '../../../core/admin/admin-api.service';
import type { AdminStats } from '../../../core/admin/admin.models';
import { apiErrorMessage } from '../../../core/api/api-error';
import { OfficialLayersService } from '../../../core/official/official-layers.service';
import type { OfficialLayer } from '../../../core/official/official.models';
import { formatDate } from '../../../core/reports/report-format';

interface Card {
  key: string;
  label: string;
  value: (s: AdminStats) => number;
  link?: string;
}

@Component({
  selector: 'app-admin-dashboard-page',
  imports: [Spinner, RouterLink],
  template: `
    <h1 class="mb-4">Panel de administración</h1>
    @if (error(); as msg) {
      <div class="alert alert-danger" role="alert">{{ msg }}</div>
    }
    <div class="row g-3">
      @for (c of cards; track c.key) {
        <div class="col-sm-6 col-lg-4">
          <section class="za-card h-100 p-3 p-md-4" [attr.aria-labelledby]="'stat-' + c.key + '-label'">
            <h2 [id]="'stat-' + c.key + '-label'" class="h6 text-body-secondary mb-1">{{ c.label }}</h2>
            <p class="za-stat mb-1" [attr.data-testid]="'stat-' + c.key">{{ stats() ? c.value(stats()!) : '—' }}</p>
            @if (c.link) {
              <a [routerLink]="c.link">Ver</a>
            }
          </section>
        </div>
      }
    </div>

    <section class="za-card p-3 p-md-4 mt-4" data-testid="datos-ayuntamiento" aria-labelledby="datos-ayto-titulo">
      <h2 id="datos-ayto-titulo" class="h5">Datos del Ayuntamiento</h2>
      <p class="small text-body-secondary">Se copian cada día de los datos abiertos del Ayuntamiento de Zaragoza.</p>
      <ul class="list-unstyled mb-3">
        @for (l of officialLayers(); track l.slug) {
          <li class="py-2 border-bottom">
            <strong>{{ l.slug === 'obras' ? 'Obras y cortes (avisos oficiales)' : l.name }}: {{ l.count }}</strong>
            <span class="d-block small">
              @if (l.syncedAt) { copiados el {{ formatDate(l.syncedAt) }} } @else { aún sin copiar }
            </span>
            @if (l.lastError) {
              <span class="d-block small text-danger">Último error: {{ l.lastError }}</span>
            }
          </li>
        }
      </ul>
      <button type="button" class="btn btn-outline-primary" [disabled]="syncing()"
              [attr.aria-busy]="syncing() ? 'true' : null" (click)="syncOfficial()">
        @if (syncing()) { <app-spinner /> }{{ syncing() ? 'Actualizando…' : 'Actualizar ahora' }}
      </button>
      <p class="small mt-2 mb-0" role="status">{{ syncMessage() }}</p>
      @if (syncError(); as msg) {
        <div class="alert alert-danger mt-2 mb-0" role="alert">{{ msg }}</div>
      }
    </section>
  `,
})
export class DashboardPage implements OnInit {
  private readonly official = inject(OfficialLayersService);
  protected readonly officialLayers = signal<OfficialLayer[]>([]);
  protected readonly syncing = signal(false);
  protected readonly syncMessage = signal('');
  protected readonly syncError = signal<string | null>(null);
  protected readonly formatDate = formatDate;
  private readonly api = inject(AdminApiService);
  protected readonly stats = signal<AdminStats | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly cards: Card[] = [
    { key: 'pendiente', label: 'Avisos pendientes', value: (s) => s.reports.pendiente, link: '/admin/avisos' },
    { key: 'aceptado', label: 'Avisos aceptados', value: (s) => s.reports.aceptado },
    { key: 'revisar', label: 'Revisar (fecha cumplida)', value: (s) => s.reports.revisar },
    { key: 'resuelto', label: 'Avisos resueltos', value: (s) => s.reports.resuelto },
    { key: 'users', label: 'Usuarios registrados', value: (s) => s.users, link: '/admin/usuarios' },
    { key: 'blockedUsers', label: 'Usuarios bloqueados', value: (s) => s.blockedUsers },
  ];

  private async loadOfficial(): Promise<void> {
    try {
      this.officialLayers.set(await this.official.layers());
    } catch {
      /* la tarjeta queda vacía; el resto del panel sigue */
    }
  }

  protected async syncOfficial(): Promise<void> {
    this.syncing.set(true);
    this.syncMessage.set('');
    this.syncError.set(null);
    try {
      const { results } = await this.api.syncOfficial();
      const failed = results.filter((r) => !r.ok).map((r) => r.slug);
      this.syncMessage.set(
        `Actualizado: ${results.length - failed.length} de ${results.length} capas.` +
          (failed.length ? ` Fallaron: ${failed.join(', ')}.` : ''),
      );
      await this.loadOfficial();
    } catch (err) {
      this.syncError.set(apiErrorMessage(err));
    } finally {
      this.syncing.set(false);
    }
  }

  async ngOnInit(): Promise<void> {
    void this.loadOfficial();
    try {
      this.stats.set(await this.api.stats());
    } catch (err) {
      this.error.set(apiErrorMessage(err));
    }
  }
}
