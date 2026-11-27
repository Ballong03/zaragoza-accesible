import { Component } from '@angular/core';

/** Círculo que gira junto al texto de un botón mientras espera al servidor (decorativo). */
@Component({
  selector: 'app-spinner',
  template: `<span class="za-spin" aria-hidden="true"></span>`,
  host: { class: 'za-spin-host' },
})
export class Spinner {}
