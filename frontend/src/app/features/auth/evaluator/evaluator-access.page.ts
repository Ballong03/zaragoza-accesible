import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { apiErrorMessage } from '../../../core/api/api-error';
import { AuthService } from '../../../core/auth/auth.service';
import { Spinner } from '../../../shared/spinner/spinner';

/** Enlace de acceso para el evaluador (/acceso-evaluador#clave=…): entra y va al Back-Office. */
@Component({
  selector: 'app-evaluator-access-page',
  imports: [RouterLink, Spinner],
  host: { class: 'd-block za-page-narrow' },
  template: `
    <div class="za-card p-4 p-md-5 text-center">
      <h1 class="h2">Acceso para la evaluación</h1>
      @if (error(); as msg) {
        <div class="alert alert-danger mt-3" role="alert">{{ msg }}</div>
        <p class="mb-0"><a routerLink="/login">Iniciar sesión</a></p>
      } @else {
        <p class="mt-3 mb-0" role="status"><app-spinner />Entrando…</p>
      }
    </div>
  `,
})
export class EvaluatorAccessPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  protected readonly error = signal<string | null>(null);

  constructor() {
    // La clave va tras «#» (no se envía a ningún servidor ni queda en sus registros).
    const fragment = inject(ActivatedRoute).snapshot.fragment ?? '';
    // Sin URLSearchParams: convertiría «+» en espacio y la clave de Render puede llevarlo.
    let key: string | null = null;
    try {
      key = fragment.startsWith('clave=') ? decodeURIComponent(fragment.slice('clave='.length)) : null;
    } catch {
      key = null; // «%» mal formado: enlace no válido
    }
    if (!key) {
      this.error.set('Enlace de acceso no válido.');
      return;
    }
    // La clave sale de la barra de direcciones (y del historial) antes de usarla.
    void this.router.navigate([], { replaceUrl: true }).then(() => this.enter(key));
  }

  private async enter(key: string): Promise<void> {
    try {
      await this.auth.loginAsEvaluator(key);
      await this.router.navigateByUrl('/admin', { replaceUrl: true });
    } catch (err) {
      this.error.set(apiErrorMessage(err));
    }
  }
}
