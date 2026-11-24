import { Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AdminApiService } from '../../../core/admin/admin-api.service';
import type { AdminStats } from '../../../core/admin/admin.models';
import { apiErrorMessage } from '../../../core/api/api-error';
import { AdminNav } from '../admin-nav/admin-nav';

interface Card {
  key: string;
  label: string;
  value: (s: AdminStats) => number;
  link?: string;
}

@Component({
  selector: 'app-admin-dashboard-page',
  imports: [RouterLink, AdminNav],
  template: `
    <app-admin-nav />
    <h1 class="mb-4">Panel de administración</h1>
    @if (error(); as msg) {
      <div class="alert alert-danger" role="alert">{{ msg }}</div>
    }
    <div class="row g-3">
      @for (c of cards; track c.key) {
        <div class="col-sm-6 col-lg-4">
          <section class="card h-100" [attr.aria-labelledby]="'stat-' + c.key + '-label'">
            <div class="card-body">
              <h2 [id]="'stat-' + c.key + '-label'" class="h6 text-body-secondary">{{ c.label }}</h2>
              <p class="display-6 mb-1" [attr.data-testid]="'stat-' + c.key">{{ stats() ? c.value(stats()!) : '—' }}</p>
              @if (c.link) {
                <a [routerLink]="c.link">Ver</a>
              }
            </div>
          </section>
        </div>
      }
    </div>
  `,
})
export class DashboardPage implements OnInit {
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

  async ngOnInit(): Promise<void> {
    try {
      this.stats.set(await this.api.stats());
    } catch (err) {
      this.error.set(apiErrorMessage(err));
    }
  }
}
