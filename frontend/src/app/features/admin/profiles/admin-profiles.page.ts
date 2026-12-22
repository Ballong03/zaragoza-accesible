import { SkeletonList } from '../../../shared/skeleton-list/skeleton-list';
import { Spinner } from '../../../shared/spinner/spinner';
import { Component, computed, ElementRef, inject, OnInit, signal, viewChild } from '@angular/core';
import { AdminApiService } from '../../../core/admin/admin-api.service';
import type { AdminProfile, ProfileInput } from '../../../core/admin/admin.models';
import { apiErrorMessage } from '../../../core/api/api-error';
import { closeDialog, openDialog } from '../../../core/dialog';
import type { ProfileSettings } from '../../../core/routing/routing.models';

@Component({
  selector: 'app-admin-profiles-page',
  imports: [SkeletonList, Spinner],
  templateUrl: './admin-profiles.page.html',
})
export class AdminProfilesPage implements OnInit {
  private readonly api = inject(AdminApiService);
  private readonly formDialog = viewChild.required<ElementRef<HTMLDialogElement>>('formDialog');
  private readonly confirmDialog =
    viewChild.required<ElementRef<HTMLDialogElement>>('confirmDialog');

  protected readonly profiles = signal<AdminProfile[] | null>(null);
  protected readonly status = signal('');
  protected readonly error = signal<string | null>(null);
  protected readonly toDelete = signal<AdminProfile | null>(null);

  protected readonly editingId = signal<number | null>(null);
  protected readonly name = signal('');
  protected readonly icon = signal('');
  protected readonly description = signal('');
  protected readonly orsProfile = signal<ProfileSettings['orsProfile']>('wheelchair');
  protected readonly inclinePct = signal(6);
  protected readonly kerbCm = signal(3);
  protected readonly shortest = signal(false);
  /** Lo que hay escrito en «Ritmo medio» (con coma o punto); vacío = el de ORS. */
  protected readonly speedText = signal('');
  protected readonly speed = computed<number | null>(() => {
    const raw = this.speedText().trim().replace(',', '.');
    return raw === '' ? null : Number(raw);
  });
  protected readonly active = signal(true);
  protected readonly submitted = signal(false);
  protected readonly formError = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly isWheelchair = computed(() => this.orsProfile() === 'wheelchair');
  protected readonly nameError = computed(() => {
    const n = this.name().trim().length;
    return n < 2 || n > 50 ? 'El nombre debe tener entre 2 y 50 caracteres.' : null;
  });
  protected readonly iconError = computed(() => {
    const i = this.icon().trim();
    return !i || i.length > 8 || /[<>]/.test(i) ? 'El icono debe ser un emoji, sin < ni >.' : null;
  });
  protected readonly inclineError = computed(() => {
    const v = this.inclinePct();
    return this.isWheelchair() && (!Number.isInteger(v) || v < 0 || v > 15)
      ? 'Entre 0 y 15.'
      : null;
  });
  /** Velocidad vacía = la de OpenRouteService. */
  protected readonly speedError = computed(() => {
    const v = this.speed();
    return v !== null && (!Number.isFinite(v) || v < 1 || v > 8) ? 'Entre 1 y 8 km/h.' : null;
  });
  protected readonly kerbError = computed(() => {
    const v = this.kerbCm();
    return this.isWheelchair() && (!Number.isInteger(v) || v < 0 || v > 31)
      ? 'Entre 0 y 31.'
      : null;
  });

  ngOnInit(): Promise<void> {
    return this.load();
  }

  private async load(): Promise<void> {
    try {
      this.profiles.set(await this.api.profiles());
    } catch (err) {
      this.error.set(apiErrorMessage(err));
    }
  }

  protected kerbCmOf(p: AdminProfile): number | null {
    return p.settings.maxKerbM === undefined ? null : Math.round(p.settings.maxKerbM * 100);
  }

  protected value(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }

  protected checked(e: Event): boolean {
    return (e.target as HTMLInputElement).checked;
  }

  protected openForm(p?: AdminProfile): void {
    this.editingId.set(p?.id ?? null);
    this.name.set(p?.name ?? '');
    this.icon.set(p?.icon ?? '');
    this.description.set(p?.description ?? '');
    this.orsProfile.set(p?.settings.orsProfile ?? 'wheelchair');
    this.inclinePct.set(p?.settings.maxInclinePct ?? 6);
    this.kerbCm.set(p ? (this.kerbCmOf(p) ?? 3) : 3);
    this.shortest.set(p?.settings.preference === 'shortest');
    this.speedText.set(p?.settings.speedKmh ? String(p.settings.speedKmh).replace('.', ',') : '');
    this.active.set(p?.active ?? true);
    this.submitted.set(false);
    this.formError.set(null);
    openDialog(this.formDialog().nativeElement);
  }

  protected closeForm(): void {
    closeDialog(this.formDialog().nativeElement);
  }

  protected async save(): Promise<void> {
    this.submitted.set(true);
    if (this.nameError() || this.iconError() || this.inclineError() || this.kerbError() || this.speedError()) return;
    const settings: ProfileSettings = { orsProfile: this.orsProfile() };
    if (this.isWheelchair()) {
      settings.maxInclinePct = this.inclinePct();
      settings.maxKerbM = this.kerbCm() / 100;
    }
    if (this.shortest()) settings.preference = 'shortest';
    const speed = this.speed();
    if (speed !== null) settings.speedKmh = speed;
    const body: ProfileInput = {
      name: this.name().trim(),
      icon: this.icon().trim(),
      description: this.description().trim(),
      settings,
      active: this.active(),
    };
    const id = this.editingId();
    this.saving.set(true);
    this.formError.set(null);
    try {
      await (id ? this.api.updateProfile(id, body) : this.api.createProfile(body));
      this.closeForm();
      this.status.set('Perfil guardado.');
      await this.load();
    } catch (err) {
      // El diálogo es modal: el error se muestra dentro, no en la página de detrás.
      this.formError.set(apiErrorMessage(err));
    } finally {
      this.saving.set(false);
    }
  }

  protected toggleActive(p: AdminProfile): Promise<void> {
    return this.run(
      () => this.api.updateProfile(p.id, { active: !p.active }),
      p.active ? `«${p.name}» desactivado.` : `«${p.name}» activado.`,
    );
  }

  protected askDelete(p: AdminProfile): void {
    this.toDelete.set(p);
    openDialog(this.confirmDialog().nativeElement);
  }

  protected cancelDelete(): void {
    closeDialog(this.confirmDialog().nativeElement);
    this.toDelete.set(null);
  }

  protected async confirmDelete(): Promise<void> {
    const p = this.toDelete();
    this.cancelDelete();
    if (p) await this.run(() => this.api.deleteProfile(p.id), `«${p.name}» borrado.`);
  }

  private async run(action: () => Promise<unknown>, done: string): Promise<void> {
    this.status.set('');
    this.error.set(null);
    try {
      await action();
      this.status.set(done);
    } catch (err) {
      this.error.set(apiErrorMessage(err));
    }
    await this.load();
  }
}
