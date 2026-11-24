import { Component, computed, ElementRef, inject, OnInit, signal, viewChild } from '@angular/core';
import { AdminApiService } from '../../../core/admin/admin-api.service';
import type { AdminReportType, ReportTypeInput } from '../../../core/admin/admin.models';
import { apiErrorMessage } from '../../../core/api/api-error';
import { closeDialog, openDialog } from '../../../core/dialog';
import { AdminNav } from '../admin-nav/admin-nav';

@Component({
  selector: 'app-admin-report-types-page',
  imports: [AdminNav],
  templateUrl: './admin-report-types.page.html',
})
export class AdminReportTypesPage implements OnInit {
  private readonly api = inject(AdminApiService);
  private readonly formDialog = viewChild.required<ElementRef<HTMLDialogElement>>('formDialog');
  private readonly confirmDialog = viewChild.required<ElementRef<HTMLDialogElement>>('confirmDialog');

  protected readonly types = signal<AdminReportType[] | null>(null);
  protected readonly status = signal('');
  protected readonly error = signal<string | null>(null);
  protected readonly toDelete = signal<AdminReportType | null>(null);

  // Formulario
  protected readonly editingId = signal<number | null>(null);
  protected readonly name = signal('');
  protected readonly icon = signal('');
  protected readonly blocksPath = signal(false);
  protected readonly radiusM = signal(0);
  protected readonly active = signal(true);
  protected readonly submitted = signal(false);
  protected readonly nameError = computed(() => {
    const n = this.name().trim().length;
    return n < 2 || n > 50 ? 'El nombre debe tener entre 2 y 50 caracteres.' : null;
  });
  protected readonly iconError = computed(() => {
    const i = this.icon().trim();
    if (!i) return 'Elige un icono (un emoji).';
    return i.length > 8 || /[<>]/.test(i) ? 'El icono debe ser un emoji, sin < ni >.' : null;
  });
  protected readonly radiusError = computed(() => {
    const r = this.radiusM();
    return this.blocksPath() && (!Number.isInteger(r) || r < 0 || r > 100) ? 'El radio va de 0 a 100 m.' : null;
  });

  ngOnInit(): Promise<void> {
    return this.load();
  }

  private async load(): Promise<void> {
    try {
      this.types.set(await this.api.reportTypes());
    } catch (err) {
      this.error.set(apiErrorMessage(err));
    }
  }

  protected openForm(t?: AdminReportType): void {
    this.editingId.set(t?.id ?? null);
    this.name.set(t?.name ?? '');
    this.icon.set(t?.icon ?? '');
    this.blocksPath.set(t?.blocksPath ?? false);
    this.radiusM.set(t?.radiusM ?? 0);
    this.active.set(t?.active ?? true);
    this.submitted.set(false);
    openDialog(this.formDialog().nativeElement);
  }

  protected closeForm(): void {
    closeDialog(this.formDialog().nativeElement);
  }

  protected value(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }

  protected checked(e: Event): boolean {
    return (e.target as HTMLInputElement).checked;
  }

  protected async save(): Promise<void> {
    this.submitted.set(true);
    if (this.nameError() || this.iconError() || this.radiusError()) return;
    const body: ReportTypeInput = {
      name: this.name().trim(),
      icon: this.icon().trim(),
      blocksPath: this.blocksPath(),
      radiusM: this.blocksPath() ? this.radiusM() : 0,
      active: this.active(),
    };
    const id = this.editingId();
    await this.run(() => (id ? this.api.updateType(id, body) : this.api.createType(body)), 'Tipo guardado.');
    if (!this.error()) this.closeForm();
  }

  protected toggleActive(t: AdminReportType): Promise<void> {
    return this.run(
      () => this.api.updateType(t.id, { active: !t.active }),
      t.active ? `«${t.name}» desactivado.` : `«${t.name}» activado.`,
    );
  }

  protected askDelete(t: AdminReportType): void {
    this.toDelete.set(t);
    openDialog(this.confirmDialog().nativeElement);
  }

  protected cancelDelete(): void {
    closeDialog(this.confirmDialog().nativeElement);
    this.toDelete.set(null);
  }

  protected async confirmDelete(): Promise<void> {
    const t = this.toDelete();
    this.cancelDelete();
    if (t) await this.run(() => this.api.deleteType(t.id), `«${t.name}» borrado.`);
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
