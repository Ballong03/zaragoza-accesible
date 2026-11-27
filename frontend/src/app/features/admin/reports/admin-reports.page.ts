import { SkeletonList } from '../../../shared/skeleton-list/skeleton-list';
import { Spinner } from '../../../shared/spinner/spinner';
import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  OnDestroy,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { AdminApiService } from '../../../core/admin/admin-api.service';
import type { AdminReportType } from '../../../core/admin/admin.models';
import { apiErrorMessage } from '../../../core/api/api-error';
import { closeDialog, openDialog } from '../../../core/dialog';
import { formatDate } from '../../../core/reports/report-format';
import { ReportsApiService } from '../../../core/reports/reports-api.service';
import type { AdminReport, AdminStatusFilter } from '../../../core/reports/reports.models';

interface Confirm {
  kind: 'reject' | 'remove';
  report: AdminReport;
}

const TABS: { id: AdminStatusFilter; label: string }[] = [
  { id: 'pendiente', label: 'Pendientes' },
  { id: 'aceptado', label: 'Aceptados' },
  { id: 'revisar', label: 'Revisar (fecha cumplida)' },
  { id: 'resuelto', label: 'Resueltos' },
];

type BusyAction = 'accept' | 'reject' | 'resolve' | 'remove' | 'analyze';

@Component({
  selector: 'app-admin-reports-page',
  imports: [SkeletonList, Spinner, RouterLink],
  templateUrl: './admin-reports.page.html',
})
export class AdminReportsPage implements OnInit, OnDestroy {
  private readonly api = inject(ReportsApiService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('confirmDialog');
  private readonly editDialog = viewChild.required<ElementRef<HTMLDialogElement>>('editDialog');
  private readonly adminApi = inject(AdminApiService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  protected readonly tabs = TABS;
  protected readonly tab = signal<AdminStatusFilter>('pendiente');
  protected readonly reports = signal<AdminReport[] | null>(null);
  protected readonly pendingCount = signal<number | null>(null);
  protected readonly endDates = signal<Record<string, string>>({});
  protected readonly photos = signal<Record<string, string>>({});
  protected readonly busy = signal<string | null>(null);
  /** Qué botón de la fila en curso espera al servidor (para su círculo de carga). */
  protected readonly busyAction = signal<BusyAction | null>(null);
  /** Error al reanalizar, por aviso: se muestra dentro de su tarjeta. */
  protected readonly aiErrors = signal<Record<string, string>>({});
  protected readonly status = signal('');
  protected readonly error = signal<string | null>(null);
  protected readonly confirm = signal<Confirm | null>(null);
  protected readonly types = signal<AdminReportType[]>([]);
  protected readonly typeFilter = signal('');
  // Edición
  protected readonly editing = signal<AdminReport | null>(null);
  protected readonly editType = signal('');
  protected readonly editDescription = signal('');
  protected readonly editEndDate = signal('');
  protected readonly editSubmitted = signal(false);
  protected readonly editError = signal<string | null>(null);
  protected readonly editSaving = signal(false);
  protected readonly editDescriptionError = computed(() => {
    const n = this.editDescription().trim().length;
    return n < 10 || n > 500 ? 'La descripción debe tener entre 10 y 500 caracteres.' : null;
  });
  protected readonly formatDate = formatDate;
  protected readonly today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });

  async ngOnInit(): Promise<void> {
    this.adminApi
      .reportTypes()
      .then((t) => this.types.set(t))
      .catch(() => undefined);
    await this.load();
  }

  protected async setTypeFilter(e: Event): Promise<void> {
    this.typeFilter.set((e.target as HTMLSelectElement).value);
    await this.load();
  }

  /** Tipos que se pueden elegir al editar: los activos y, si está inactivo, el que ya tiene el aviso. */
  protected editTypeOptions(): { slug: string; label: string }[] {
    const current = this.editing()?.type;
    const opts = this.types()
      .filter((t) => t.active)
      .map((t) => ({ slug: t.slug, label: `${t.icon} ${t.name}` }));
    if (current && !opts.some((o) => o.slug === current.slug)) {
      opts.unshift({ slug: current.slug, label: `${current.icon} ${current.name} (inactivo)` });
    }
    return opts;
  }

  protected startEdit(r: AdminReport): void {
    this.editing.set(r);
    this.editType.set(r.type.slug);
    this.editDescription.set(r.description);
    this.editEndDate.set(r.expectedEndDate ?? '');
    this.editSubmitted.set(false);
    this.editError.set(null);
    openDialog(this.editDialog().nativeElement);
  }

  protected cancelEdit(): void {
    closeDialog(this.editDialog().nativeElement);
    this.editing.set(null);
  }

  protected spinning(r: AdminReport, kind: BusyAction): boolean {
    return this.busy() === r.id && this.busyAction() === kind;
  }

  protected editValue(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }

  protected async reanalyze(r: AdminReport): Promise<void> {
    this.busy.set(r.id);
    this.busyAction.set('analyze');
    this.aiErrors.update((e) => Object.fromEntries(Object.entries(e).filter(([id]) => id !== r.id)));
    try {
      const updated = await this.api.analyze(r.id);
      this.reports.update((list) => (list ?? []).map((x) => (x.id === r.id ? updated : x)));
    } catch (err) {
      this.aiErrors.update((e) => ({ ...e, [r.id]: apiErrorMessage(err) }));
    } finally {
      this.busy.set(null);
      this.busyAction.set(null);
    }
  }

  protected async saveEdit(): Promise<void> {
    const r = this.editing();
    if (!r || this.editSaving()) return;
    this.editSubmitted.set(true);
    this.editError.set(null);
    if (this.editDescriptionError()) return;
    // Solo lo que ha cambiado: así un aviso de un tipo desactivado o con la fecha ya vencida se puede corregir.
    const patch: { type?: string; description?: string; expectedEndDate?: string | null } = {};
    if (this.editType() !== r.type.slug) patch.type = this.editType();
    if (this.editDescription().trim() !== r.description)
      patch.description = this.editDescription().trim();
    const end = this.editEndDate() || null;
    if (end !== r.expectedEndDate) patch.expectedEndDate = end;
    if (Object.keys(patch).length === 0) {
      this.cancelEdit();
      return;
    }
    this.editSaving.set(true);
    try {
      const updated = await this.api.update(r.id, patch);
      this.reports.update((list) => (list ?? []).map((x) => (x.id === r.id ? updated : x)));
      this.cancelEdit();
      this.status.set('Aviso actualizado.');
    } catch (err) {
      this.editError.set(apiErrorMessage(err));
      void this.load();
    } finally {
      this.editSaving.set(false);
    }
  }

  protected async selectTab(id: AdminStatusFilter): Promise<void> {
    this.tab.set(id);
    this.status.set('');
    this.error.set(null);
    await this.load();
  }

  private async load(): Promise<void> {
    this.reports.set(null);
    try {
      const list = await this.api.adminList(this.tab(), this.typeFilter() || undefined);
      this.reports.set(list);
      if (this.tab() === 'pendiente') this.pendingCount.set(list.length);
      for (const r of list.filter((x) => x.hasPhoto && !this.photos()[x.id])) {
        this.api
          .photoBlobUrl(r.id)
          .then((url) => this.photos.update((p) => ({ ...p, [r.id]: url })))
          .catch(() => undefined);
      }
    } catch (err) {
      this.reports.set([]);
      this.error.set(apiErrorMessage(err));
    }
  }

  protected setEndDate(id: string, e: Event): void {
    const value = (e.target as HTMLInputElement).value;
    this.endDates.update((d) => ({ ...d, [id]: value }));
  }

  protected accept(r: AdminReport): Promise<void> {
    return this.run(
      r,
      () => this.api.accept(r.id, this.endDates()[r.id] || null),
      'Aviso aceptado.',
      'accept',
    );
  }

  protected resolve(r: AdminReport): Promise<void> {
    return this.run(r, () => this.api.resolve(r.id), 'Aviso marcado como resuelto.', 'resolve');
  }

  protected askConfirm(kind: Confirm['kind'], report: AdminReport): void {
    this.confirm.set({ kind, report });
    const d = this.dialog().nativeElement;
    if (typeof d.showModal === 'function') d.showModal();
    else d.setAttribute('open', '');
  }

  protected closeConfirm(): void {
    const d = this.dialog().nativeElement;
    if (typeof d.close === 'function' && d.open) d.close();
    else d.removeAttribute('open');
    this.confirm.set(null);
  }

  protected async doConfirm(): Promise<void> {
    const c = this.confirm();
    this.closeConfirm();
    if (!c) return;
    if (c.kind === 'reject')
      await this.run(c.report, () => this.api.reject(c.report.id), 'Aviso rechazado y borrado.', 'reject');
    else await this.run(c.report, () => this.api.remove(c.report.id), 'Aviso eliminado.', 'remove');
  }

  /** Ejecuta una acción: quita el aviso de la lista y lo anuncia; un error (p. ej. 409) se muestra y recarga. */
  private async run(
    r: AdminReport,
    action: () => Promise<unknown>,
    done: string,
    kind: BusyAction,
  ): Promise<void> {
    this.busy.set(r.id);
    this.busyAction.set(kind);
    this.status.set('');
    this.error.set(null);
    try {
      await action();
      const index = (this.reports() ?? []).findIndex((x) => x.id === r.id);
      this.reports.update((list) => (list ?? []).filter((x) => x.id !== r.id));
      this.focusAfterRemoval(index);
      if (this.tab() === 'pendiente') this.pendingCount.set(this.reports()!.length);
      this.status.set(done);
    } catch (err) {
      this.error.set(apiErrorMessage(err));
      await this.load();
    } finally {
      this.busy.set(null);
      this.busyAction.set(null);
    }
  }

  /** El botón pulsado desaparece con su aviso: el foco pasa al siguiente aviso o, si no quedan, al título. */
  private focusAfterRemoval(index: number): void {
    afterNextRender(
      () => {
        const headings = this.host.nativeElement.querySelectorAll<HTMLElement>('li.card h2');
        const target =
          headings[Math.min(index, headings.length - 1)] ??
          this.host.nativeElement.querySelector('h1');
        target?.focus();
      },
      { injector: this.injector },
    );
  }

  ngOnDestroy(): void {
    for (const url of Object.values(this.photos())) URL.revokeObjectURL(url);
  }
}
