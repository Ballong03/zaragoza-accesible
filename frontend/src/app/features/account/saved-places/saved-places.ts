import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { apiErrorMessage } from '../../../core/api/api-error';
import { closeDialog, openDialog } from '../../../core/dialog';
import { SavedPlacesService, type SavedPlace } from '../../../core/places/saved-places.service';
import type { Place } from '../../../core/routing/routing.models';
import { SkeletonList } from '../../../shared/skeleton-list/skeleton-list';
import { Spinner } from '../../../shared/spinner/spinner';
import { PlaceAutocomplete } from '../../map/place-autocomplete/place-autocomplete';

const MAX = 10;

/** «Mis lugares» en «Mi cuenta»: guardar, editar y borrar lugares frecuentes. */
@Component({
  selector: 'app-my-saved-places',
  imports: [PlaceAutocomplete, SkeletonList, Spinner],
  template: `
    <section class="za-card p-3 p-md-4 mt-4" aria-labelledby="mis-lugares">
      <h2 id="mis-lugares" class="h4" tabindex="-1" #heading>Mis lugares</h2>
      <p class="visually-hidden" role="status">{{ status() }}</p>

      @if (!svc.loaded()) {
        <app-skeleton-list [rows]="2" />
      } @else if (svc.failed()) {
        <p class="alert alert-warning mb-0" role="alert">No se han podido cargar tus lugares. Inténtalo de nuevo más tarde.</p>
      } @else {
        @if (svc.places().length === 0) {
          <p class="text-body-secondary">
            Todavía no tienes lugares guardados. Guarda los sitios a los que vas a menudo para elegirlos rápido como origen o destino.
          </p>
        } @else {
          <ul class="list-unstyled mb-3 za-alerts">
            @for (p of svc.places(); track p.id) {
              <li class="za-alerts__item d-flex flex-wrap gap-2 align-items-center">
                <div class="me-auto">
                  <strong>{{ p.name }}</strong>
                  <span class="d-block small text-body-secondary">{{ p.label }}</span>
                </div>
                <button type="button" class="btn btn-sm btn-outline-primary" (click)="startEdit(p)">Editar</button>
                <button type="button" class="btn btn-sm btn-outline-danger" (click)="askRemove(p)">Borrar</button>
              </li>
            }
          </ul>
        }

        @if (editing() || svc.places().length < max) {
          <form class="za-saved-form" (submit)="$event.preventDefault(); save()" novalidate>
            <h3 class="h6 mb-2">{{ editing() ? 'Editar «' + editing()!.name + '»' : 'Añadir un lugar' }}</h3>
            @if (error(); as msg) {
              <div class="alert alert-danger py-2" role="alert">{{ msg }}</div>
            }
            <div class="mb-2">
              <label class="form-label fw-semibold" for="lugar-nombre">Nombre</label>
              <input id="lugar-nombre" class="form-control" maxlength="40" autocomplete="off" placeholder="Por ejemplo, Casa"
                     [value]="name()" (input)="name.set($any($event.target).value)"
                     [class.is-invalid]="submitted() && !name().trim()"
                     [attr.aria-describedby]="submitted() && !name().trim() ? 'lugar-nombre-error' : null" />
              @if (submitted() && !name().trim()) {
                <div id="lugar-nombre-error" class="invalid-feedback">Escribe un nombre para el lugar.</div>
              }
            </div>
            <div class="mb-3">
              <app-place-autocomplete label="Dirección" inputId="lugar-direccion" [(value)]="place"
                                      [invalid]="submitted() && !place()"
                                      [describedBy]="submitted() && !place() ? 'lugar-direccion-error' : null" />
              @if (submitted() && !place()) {
                <div id="lugar-direccion-error" class="invalid-feedback d-block">Elige la dirección de la lista.</div>
              }
            </div>
            <div class="d-flex flex-wrap gap-2">
              <button type="submit" class="btn btn-primary" [disabled]="saving()" [attr.aria-busy]="saving() ? 'true' : null">
                @if (saving()) { <app-spinner /> }{{ editing() ? 'Guardar cambios' : 'Guardar lugar' }}
              </button>
              @if (editing()) {
                <button type="button" class="btn btn-outline-secondary" (click)="reset()">Cancelar</button>
              }
            </div>
          </form>
        } @else {
          <p class="mb-0 text-body-secondary">Has llegado al máximo de 10 lugares.</p>
        }
      }

      <dialog #confirmDialog class="za-dialog" aria-labelledby="borrar-lugar-titulo" (cancel)="removing.set(null)">
        <h2 id="borrar-lugar-titulo" class="h5">¿Borrar «{{ removing()?.name }}»?</h2>
        <p class="text-body-secondary">{{ removing()?.label }}</p>
        <div class="d-flex gap-2 justify-content-end">
          <button type="button" class="btn btn-outline-secondary" (click)="closeConfirm()">Cancelar</button>
          <button type="button" class="btn btn-danger" (click)="remove()">Sí, borrar</button>
        </div>
      </dialog>
    </section>
  `,
})
export class MySavedPlaces {
  protected readonly svc = inject(SavedPlacesService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('confirmDialog');
  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');
  private readonly host: ElementRef<HTMLElement> = inject(ElementRef);
  protected readonly max = MAX;

  protected readonly name = signal('');
  readonly place = signal<Place | null>(null);
  protected readonly editing = signal<SavedPlace | null>(null);
  protected readonly removing = signal<SavedPlace | null>(null);
  protected readonly submitted = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly status = signal('');

  protected startEdit(p: SavedPlace): void {
    this.editing.set(p);
    this.name.set(p.name);
    this.place.set({ label: p.label, lon: p.lon, lat: p.lat });
    this.submitted.set(false);
    this.error.set(null);
    // El formulario está más abajo: el foco va a su primer campo.
    setTimeout(() => this.host.nativeElement.querySelector<HTMLInputElement>('#lugar-nombre')?.focus());
  }

  protected reset(): void {
    this.editing.set(null);
    this.name.set('');
    this.place.set(null);
    this.submitted.set(false);
    this.error.set(null);
  }

  protected async save(): Promise<void> {
    this.submitted.set(true);
    this.error.set(null);
    const name = this.name().trim();
    const place = this.place();
    if (!name || !place || this.saving()) return;
    this.saving.set(true);
    try {
      const editing = this.editing();
      if (editing) await this.svc.update(editing.id, { name, place });
      else await this.svc.create(name, place);
      this.status.set(editing ? 'Cambios guardados.' : 'Lugar guardado.');
      this.reset();
    } catch (err) {
      this.error.set(apiErrorMessage(err));
    } finally {
      this.saving.set(false);
    }
  }

  protected askRemove(p: SavedPlace): void {
    this.removing.set(p);
    openDialog(this.dialog().nativeElement);
  }

  protected closeConfirm(): void {
    this.removing.set(null);
    closeDialog(this.dialog().nativeElement);
  }

  protected async remove(): Promise<void> {
    const p = this.removing();
    this.closeConfirm();
    if (!p) return;
    try {
      await this.svc.remove(p.id);
      if (this.editing()?.id === p.id) this.reset();
      this.status.set('Lugar borrado.');
      // El botón «Borrar» ya no existe: el foco vuelve al título de la sección.
      this.heading().nativeElement.focus();
    } catch (err) {
      this.error.set(apiErrorMessage(err));
    }
  }
}
