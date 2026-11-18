import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-not-found-page',
  imports: [RouterLink],
  template: `
    <h1>Página no encontrada</h1>
    <p>La dirección no existe. <a routerLink="/">Volver al mapa</a>.</p>
  `,
})
export class NotFoundPage {}
