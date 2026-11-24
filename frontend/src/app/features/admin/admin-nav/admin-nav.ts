import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

@Component({
  selector: 'app-admin-nav',
  imports: [RouterLink, RouterLinkActive],
  template: `
    <nav aria-label="Administración" class="mb-3">
      <ul class="nav nav-pills flex-wrap gap-1">
        @for (l of links; track l.path) {
          <li class="nav-item">
            <a class="nav-link" [routerLink]="l.path" routerLinkActive="active" ariaCurrentWhenActive="page"
               [routerLinkActiveOptions]="{ exact: true }">{{ l.label }}</a>
          </li>
        }
      </ul>
    </nav>
  `,
})
export class AdminNav {
  protected readonly links = [
    { path: '/admin', label: 'Panel' },
    { path: '/admin/avisos', label: 'Avisos' },
    { path: '/admin/usuarios', label: 'Usuarios' },
    { path: '/admin/tipos', label: 'Tipos de aviso' },
    { path: '/admin/perfiles', label: 'Perfiles' },
  ];
}
