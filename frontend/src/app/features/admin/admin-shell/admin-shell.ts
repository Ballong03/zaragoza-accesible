import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AdminNav } from '../admin-nav/admin-nav';

/** Marco del Back-Office: menú lateral (en móvil, arriba) y la página de la ruta hija. */
@Component({
  selector: 'app-admin-shell',
  imports: [RouterOutlet, AdminNav],
  template: `
    <div class="za-admin">
      <app-admin-nav class="za-admin__nav" />
      <div class="za-admin__content"><router-outlet /></div>
    </div>
  `,
  styles: `
    .za-admin { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1.5rem; }
    .za-admin__nav { min-width: 0; }
    .za-admin__content { min-width: 0; }
    @media (min-width: 992px) {
      .za-admin { grid-template-columns: 240px minmax(0, 1fr); align-items: start; }
      .za-admin__nav { position: sticky; top: 1rem; }
    }
  `,
})
export class AdminShell {}
