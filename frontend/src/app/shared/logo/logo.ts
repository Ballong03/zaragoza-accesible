import { Component, input } from '@angular/core';

/**
 * Logotipo de Zaragoza a Paso: la «Z» que se convierte en camino, una persona andando y la flecha.
 * Es decorativo (alt vacío): el nombre de la app va siempre en texto al lado.
 */
@Component({
  selector: 'app-logo',
  template: `<img src="brand/logo-mark.png" alt="" [attr.height]="size()" [attr.width]="width()" />`,
  host: { style: 'display:inline-flex;flex:none' },
})
export class Logo {
  /** Alto en px (el ancho sale de la proporción del logotipo, ~1,56:1). */
  readonly size = input(30);
  protected width = () => Math.round(this.size() * 1.56);
}
