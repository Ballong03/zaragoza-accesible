import { Component, inject } from '@angular/core';
import { StartupService } from '../../core/startup/startup.service';

const reducedMotion = (): boolean =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Pantalla de arranque «Ruta por Zaragoza»: solo se ve si el servidor tarda en despertar. */
@Component({
  selector: 'app-startup-screen',
  template: `
    @if (startup.visible()) {
      <div class="za-startup" [class.za-startup--leaving]="startup.leaving()">
        <div class="za-startup__inner">
          <svg class="za-startup__scene" viewBox="0 0 300 200" aria-hidden="true" focusable="false">
            <g fill="#ffffff22">
              <rect x="20" y="96" width="34" height="70" />
              <rect x="60" y="80" width="18" height="86" />
              <rect x="62" y="62" width="14" height="18" />
              <circle cx="69" cy="58" r="7" />
              <rect x="88" y="104" width="120" height="62" />
              <path d="M118 104a30 30 0 0 1 60 0z" />
              <rect x="216" y="80" width="18" height="86" />
              <rect x="218" y="62" width="14" height="18" />
              <circle cx="225" cy="58" r="7" />
              <rect x="244" y="100" width="40" height="66" />
            </g>
            <path id="za-startup-ruta" d="M18 182 C80 150 120 196 170 170 S250 150 284 178" fill="none"
                  stroke="#f2b632" stroke-width="5" stroke-linecap="round" stroke-dasharray="6 10" />
            <circle cx="284" cy="178" r="6" fill="#fff" />
            @if (animate && startup.state() !== 'down') {
              <circle class="za-startup__dot" r="9" fill="#f2b632">
                <animateMotion dur="3.6s" repeatCount="indefinite">
                  <mpath href="#za-startup-ruta" />
                </animateMotion>
              </circle>
            } @else {
              <circle class="za-startup__dot" cx="18" cy="182" r="9" fill="#f2b632" />
            }
          </svg>

          @if (startup.state() === 'down') {
            <p class="za-startup__msg">No se puede conectar con el servidor.</p>
            <p class="za-startup__sub">Comprueba tu conexión o inténtalo de nuevo en unos minutos.</p>
            <div class="za-startup__actions">
              <button type="button" class="za-startup__btn za-startup__btn--main" (click)="startup.retry()">Reintentar</button>
              <button type="button" class="za-startup__btn" (click)="skip()">Ver el mapa mientras tanto</button>
            </div>
          } @else {
            <p class="za-startup__msg" aria-hidden="true">
              @for (m of [startup.message()]; track m) {
                <span class="za-startup__fade">{{ m }}</span>
              }
            </p>
            <div class="za-startup__bar" role="progressbar" aria-label="Progreso de la carga"
                 aria-valuemin="0" aria-valuemax="100" [attr.aria-valuenow]="round(startup.progress())"
                 aria-valuetext="Cargando">
              <i [style.width.%]="startup.progress()"></i>
            </div>
            <p class="za-startup__sub">La primera visita puede tardar hasta un minuto</p>
            @if (startup.canSkip()) {
              <div class="za-startup__actions">
                <button type="button" class="za-startup__btn" (click)="skip()">Ver el mapa mientras tanto</button>
              </div>
            }
          }
        </div>
      </div>
    }
  `,
})
export class StartupScreen {
  protected readonly startup = inject(StartupService);
  protected readonly animate = !reducedMotion();
  /** Cierra la pantalla y lleva el foco al contenido (el botón pulsado desaparece). */
  protected skip(): void {
    this.startup.skip();
    // La app deja de estar «inert» en el siguiente pintado; entonces ya se puede enfocar.
    setTimeout(() => document.getElementById('contenido')?.focus());
  }

  protected round(n: number): number {
    return Math.round(n);
  }
}
