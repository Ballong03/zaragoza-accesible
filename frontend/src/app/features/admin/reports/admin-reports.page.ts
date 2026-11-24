import { afterNextRender, Component, ElementRef, inject, Injector, OnDestroy, OnInit, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AdminNav } from '../admin-nav/admin-nav';
import { apiErrorMessage } from '../../../core/api/api-error';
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

@Component({
  selector: 'app-admin-reports-page',
  imports: [RouterLink, AdminNav],
  templateUrl: './admin-reports.page.html',
})
export class AdminReportsPage implements OnInit, OnDestroy {
  private readonly api = inject(ReportsApiService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('confirmDialog');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  protected readonly tabs = TABS;
  protected readonly tab = signal<AdminStatusFilter>('pendiente');
  protected readonly reports = signal<AdminReport[] | null>(null);
  protected readonly pendingCount = signal<number | null>(null);
  protected readonly endDates = signal<Record<string, string>>({});
  protected readonly photos = signal<Record<string, string>>({});
  protected readonly busy = signal<string | null>(null);
  protected readonly status = signal('');
  protected readonly error = signal<string | null>(null);
  protected readonly confirm = signal<Confirm | null>(null);
  protected readonly formatDate = formatDate;
  protected readonly today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });

  ngOnInit(): Promise<void> {
    return this.load();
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
      const list = await this.api.adminList(this.tab());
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
    return this.run(r, () => this.api.accept(r.id, this.endDates()[r.id] || null), 'Aviso aceptado.');
  }

  protected resolve(r: AdminReport): Promise<void> {
    return this.run(r, () => this.api.resolve(r.id), 'Aviso marcado como resuelto.');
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
    if (c.kind === 'reject') await this.run(c.report, () => this.api.reject(c.report.id), 'Aviso rechazado y borrado.');
    else await this.run(c.report, () => this.api.remove(c.report.id), 'Aviso eliminado.');
  }

  /** Ejecuta una acción: quita el aviso de la lista y lo anuncia; un error (p. ej. 409) se muestra y recarga. */
  private async run(r: AdminReport, action: () => Promise<unknown>, done: string): Promise<void> {
    this.busy.set(r.id);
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
    }
  }

  /** El botón pulsado desaparece con su aviso: el foco pasa al siguiente aviso o, si no quedan, al título. */
  private focusAfterRemoval(index: number): void {
    afterNextRender(
      () => {
        const headings = this.host.nativeElement.querySelectorAll<HTMLElement>('li.card h2');
        const target = headings[Math.min(index, headings.length - 1)] ?? this.host.nativeElement.querySelector('h1');
        target?.focus();
      },
      { injector: this.injector },
    );
  }

  ngOnDestroy(): void {
    for (const url of Object.values(this.photos())) URL.revokeObjectURL(url);
  }
}
