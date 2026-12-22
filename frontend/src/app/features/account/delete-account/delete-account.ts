import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { AccountService } from '../../../core/account/account.service';
import { apiErrorMessage } from '../../../core/api/api-error';
import { AuthService } from '../../../core/auth/auth.service';
import { closeDialog, openDialog } from '../../../core/dialog';
import { Spinner } from '../../../shared/spinner/spinner';

export const DELETED_NOTICE = 'Tu cuenta se ha borrado. Gracias por usar Zaragoza a Paso.';

/** «Borrar mi cuenta»: con confirmación; los avisos se quedan sin tus datos o se borran si lo eliges. */
@Component({
  selector: 'app-delete-account',
  imports: [Spinner],
  template: `
    <section class="za-card za-card--peligro p-3 p-md-4 mt-4" aria-labelledby="borrar-cuenta">
      <h2 id="borrar-cuenta" class="h4">Borrar mi cuenta</h2>
      <p>Se borran tu cuenta, tu perfil de movilidad y tus lugares guardados. No se puede deshacer.</p>
      <button #openButton type="button" class="btn btn-outline-danger" (click)="ask()">Borrar mi cuenta</button>

      <dialog #confirmDialog class="za-dialog" aria-labelledby="borrar-cuenta-titulo" aria-describedby="borrar-cuenta-texto"
              (cancel)="$event.preventDefault(); cancel()">
        <h2 id="borrar-cuenta-titulo" class="h5">¿Borrar tu cuenta?</h2>
        <p id="borrar-cuenta-texto">
          Se borran tu cuenta, tu perfil de movilidad y tus lugares guardados, y se cierra tu sesión.
          <strong>No se puede deshacer.</strong>
        </p>
        <div class="form-check mb-3">
          <input id="borrar-avisos" class="form-check-input" type="checkbox" [checked]="withReports()"
                 (change)="withReports.set($any($event.target).checked)" aria-describedby="borrar-avisos-ayuda" />
          <label for="borrar-avisos" class="form-check-label">Borrar también mis avisos</label>
          <div id="borrar-avisos-ayuda" class="form-text">
            Si no, tus avisos siguen publicados sin tu nombre ni tu cuenta, porque ayudan a otras personas.
          </div>
        </div>
        @if (error(); as msg) {
          <p class="alert alert-danger py-2" role="alert">{{ msg }}</p>
        }
        <div class="d-flex flex-wrap gap-2 justify-content-end">
          <button type="button" class="btn btn-outline-secondary" (click)="cancel()" [disabled]="deleting()">Cancelar</button>
          <button type="button" class="btn btn-danger" (click)="confirm()" [attr.aria-busy]="deleting() ? 'true' : null">
            @if (deleting()) { <app-spinner /> Borrando… } @else { Sí, borrar mi cuenta }
          </button>
        </div>
      </dialog>
    </section>
  `,
  styles: `
    .za-card--peligro {
      border-left: 4px solid var(--za-ladrillo);
    }
  `,
})
export class DeleteAccount {
  private readonly account = inject(AccountService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('confirmDialog');
  private readonly openButton = viewChild.required<ElementRef<HTMLButtonElement>>('openButton');
  protected readonly withReports = signal(false);
  protected readonly deleting = signal(false);
  protected readonly error = signal<string | null>(null);

  protected ask(): void {
    this.withReports.set(false);
    this.error.set(null);
    openDialog(this.dialog().nativeElement);
  }

  protected cancel(): void {
    if (this.deleting()) return;
    closeDialog(this.dialog().nativeElement);
    this.openButton().nativeElement.focus();
  }

  protected async confirm(): Promise<void> {
    if (this.deleting()) return;
    this.deleting.set(true);
    this.error.set(null);
    try {
      await this.account.deleteAccount(this.withReports());
      closeDialog(this.dialog().nativeElement);
      this.auth.logout();
      await this.router.navigateByUrl('/', { state: { notice: DELETED_NOTICE } });
    } catch (err) {
      this.error.set(apiErrorMessage(err));
    } finally {
      this.deleting.set(false);
    }
  }
}
