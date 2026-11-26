import {
  afterNextRender,
  Component,
  ElementRef,
  inject,
  input,
  NgZone,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { apiErrorMessage } from '../../core/api/api-error';
import { AuthService } from '../../core/auth/auth.service';
import { GOOGLE_CLIENT_ID, GOOGLE_IDENTITY_LOADER } from '../../core/auth/google-script';

const LOAD_ERROR = 'No se ha podido cargar el botón de Google.';

/** Botón oficial «Continuar con Google»: crea la cuenta o entra en ella y navega a `returnUrl`. */
@Component({
  selector: 'app-google-button',
  template: `
    @if (clientId) {
      <div class="za-or" aria-hidden="true"><span>o</span></div>
      @if (error(); as msg) {
        <div class="alert alert-danger" role="alert">{{ msg }}</div>
      }
      @if (loading()) {
        <p class="visually-hidden" role="status">Entrando con Google…</p>
      }
      <div #slot class="za-google-slot"></div>
      @if (note(); as n) {
        <p class="form-text mt-2 mb-0">{{ n }}</p>
      }
    }
  `,
})
export class GoogleButton {
  readonly returnUrl = input<string>('/');
  readonly note = input<string | null>(null);

  protected readonly clientId = inject(GOOGLE_CLIENT_ID);
  private readonly loader = inject(GOOGLE_IDENTITY_LOADER);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly zone = inject(NgZone);
  private readonly slot = viewChild<ElementRef<HTMLElement>>('slot');

  protected readonly error = signal<string | null>(null);
  protected readonly loading = signal(false);

  constructor() {
    afterNextRender(() => void this.render());
  }

  private async render(): Promise<void> {
    const el = this.slot()?.nativeElement;
    if (!this.clientId || !el) return;
    try {
      const gsi = await this.loader();
      gsi.initialize({
        client_id: this.clientId,
        // Google llama fuera de Angular: se vuelve a entrar para que los cambios se pinten.
        callback: ({ credential }) => this.zone.run(() => void this.signIn(credential)),
        ux_mode: 'popup',
      });
      gsi.renderButton(el, {
        type: 'standard',
        text: 'continue_with',
        locale: 'es',
        theme: 'outline',
        size: 'large',
        shape: 'rectangular',
        // Google admite entre 200 y 400 px: se ajusta al ancho del formulario.
        width: Math.max(200, Math.min(400, Math.round(el.clientWidth || 400))),
      });
    } catch {
      this.error.set(LOAD_ERROR);
    }
  }

  private async signIn(credential: string): Promise<void> {
    if (this.loading()) return;
    this.error.set(null);
    this.loading.set(true);
    try {
      await this.auth.loginWithGoogle(credential);
      await this.router.navigateByUrl(this.returnUrl());
    } catch (err) {
      this.error.set(apiErrorMessage(err));
    } finally {
      this.loading.set(false);
    }
  }
}
