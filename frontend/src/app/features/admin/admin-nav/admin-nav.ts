import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

@Component({
  selector: 'app-admin-nav',
  imports: [RouterLink, RouterLinkActive],
  template: `
    <nav aria-label="Administración" class="za-admin-nav">
      <ul class="za-admin-nav__list">
        @for (l of links; track l.path) {
          <li>
            <a class="za-admin-nav__link" [routerLink]="l.path" routerLinkActive="active" ariaCurrentWhenActive="page"
               [routerLinkActiveOptions]="{ exact: true }">{{ l.label }}</a>
          </li>
        }
      </ul>
    </nav>
  `,
  styles: `
    .za-admin-nav { background: var(--za-superficie); border: 1px solid var(--za-linea); border-radius: 18px; padding: 0.5rem; }
    .za-admin-nav__list { list-style: none; margin: 0; padding: 0; display: flex; gap: 0.25rem; overflow-x: auto; }
    .za-admin-nav__link {
      display: flex; align-items: center; min-height: 44px; padding: 0.5rem 0.9rem; border-radius: 10px;
      color: var(--za-tinta); text-decoration: none; white-space: nowrap;
    }
    .za-admin-nav__link:hover { background: var(--za-cierzo); }
    .za-admin-nav__link.active { background: var(--za-ebro-claro); color: var(--za-ebro); font-weight: 700; box-shadow: inset 4px 0 0 var(--za-ebro); }
    @media (min-width: 992px) {
      .za-admin-nav__list { flex-direction: column; overflow: visible; }
    }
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
