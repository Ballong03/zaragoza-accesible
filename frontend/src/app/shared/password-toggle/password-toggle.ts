import { Component, input, signal } from '@angular/core';

/**
 * Botón «Mostrar contraseña» para el campo que se le pasa. Es un interruptor (aria-pressed): el nombre no cambia
 * y el lector anuncia si está activado. Va dentro de un .input-group, justo después del campo.
 */
@Component({
  selector: 'app-password-toggle',
  host: { class: 'za-password-toggle' },
  template: `
    <button type="button" class="btn btn-outline-secondary h-100" [attr.aria-pressed]="shown()"
            [attr.aria-controls]="field().id" (click)="toggle()">
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false" fill="none"
           stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" />
        @if (shown()) { <path d="M3 3l18 18" /> }
      </svg>
      <span class="visually-hidden">Mostrar contraseña</span>
    </button>
  `,
  styles: `
    :host { display: flex; }
    button { min-width: 48px; border-top-left-radius: 0; border-bottom-left-radius: 0; }
  `,
})
export class PasswordToggle {
  readonly field = input.required<HTMLInputElement>();
  protected readonly shown = signal(false);

  protected toggle(): void {
    const next = !this.shown();
    this.shown.set(next);
    this.field().type = next ? 'text' : 'password';
  }
}
