import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-not-found-page',
  imports: [RouterLink],
  template: `
    <div class="za-card za-page-narrow p-4 p-md-5 text-center">
      <h1>Página no encontrada</h1>
      <p class="mb-4">La dirección no existe o ha cambiado. Puedes volver al mapa o avisar de un problema.</p>
      <div class="d-flex flex-wrap gap-2 justify-content-center">
        <a class="btn btn-primary" routerLink="/">Volver al mapa</a>
        <a class="btn btn-outline-primary" routerLink="/avisar">Avisar de un problema</a>
      </div>
    </div>
  `,
})
export class NotFoundPage {}
