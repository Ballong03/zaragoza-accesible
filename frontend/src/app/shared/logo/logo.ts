import { Component, input } from '@angular/core';

/** Logotipo: azulejo color Ebro con una estrella mudéjar de ocho puntas en oro. Decorativo. */
@Component({
  selector: 'app-logo',
  template: `
    <svg [attr.width]="size()" [attr.height]="size()" viewBox="0 0 30 30" aria-hidden="true" focusable="false">
      <rect width="30" height="30" rx="7" fill="#0b5f6e" />
      <path d="M15 4l3.2 7.8L26 15l-7.8 3.2L15 26l-3.2-7.8L4 15l7.8-3.2z" fill="#f2b632" />
      <circle cx="15" cy="15" r="3" fill="#0b5f6e" />
    </svg>
  `,
  host: { style: 'display:inline-flex;flex:none' },
})
export class Logo {
  readonly size = input(30);
}
