import { HttpClient } from '@angular/common/http';
import { Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { apiErrorMessage } from '../../../core/api/api-error';

interface AdminStats {
  users: number;
}

@Component({
  selector: 'app-admin-dashboard-page',
  imports: [RouterLink],
  template: `
    <nav aria-label="Administración" class="mb-3">
      <strong aria-current="page">Panel</strong> · <a routerLink="/admin/avisos">Avisos</a>
    </nav>
    <h1 class="mb-4">Panel de administración</h1>
    <p><a routerLink="/admin/avisos" class="btn btn-primary">Moderar avisos</a></p>
    @if (error(); as msg) {
      <div class="alert alert-danger" role="alert">{{ msg }}</div>
    }
    <div class="row g-3">
      <div class="col-sm-6 col-lg-3">
        <section class="card h-100" aria-labelledby="stat-users-label">
          <div class="card-body">
            <h2 id="stat-users-label" class="h6 text-body-secondary">Usuarios registrados</h2>
            <p class="display-6 mb-0" data-testid="stat-users">{{ stats()?.users ?? '—' }}</p>
          </div>
        </section>
      </div>
    </div>
  `,
})
export class DashboardPage implements OnInit {
  private readonly http = inject(HttpClient);
  protected readonly stats = signal<AdminStats | null>(null);
  protected readonly error = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    try {
      this.stats.set(await firstValueFrom(this.http.get<AdminStats>(`${environment.apiUrl}/admin/stats`)));
    } catch (err) {
      this.error.set(apiErrorMessage(err));
    }
  }
}
