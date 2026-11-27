import { SkeletonList } from '../../../shared/skeleton-list/skeleton-list';
import {
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { debounceTime, Subject } from 'rxjs';
import { AdminApiService, type UserQuery } from '../../../core/admin/admin-api.service';
import type { AdminUser, Paged } from '../../../core/admin/admin.models';
import { apiErrorMessage } from '../../../core/api/api-error';
import { AuthService } from '../../../core/auth/auth.service';
import { formatDate } from '../../../core/reports/report-format';

@Component({
  selector: 'app-admin-users-page',
  imports: [SkeletonList],
  templateUrl: './admin-users.page.html',
})
export class AdminUsersPage implements OnInit {
  private readonly api = inject(AdminApiService);
  private readonly auth = inject(AuthService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('confirmDialog');
  private readonly searches = new Subject<string>();
  private readonly roleDialog = viewChild.required<ElementRef<HTMLDialogElement>>('roleDialog');

  protected readonly q = signal('');
  protected readonly role = signal<UserQuery['role']>('');
  protected readonly blocked = signal<UserQuery['blocked']>('');
  protected readonly page = signal(1);
  protected readonly data = signal<Paged<AdminUser> | null>(null);
  protected readonly pages = computed(() => {
    const d = this.data();
    return d ? Math.max(1, Math.ceil(d.total / d.pageSize)) : 1;
  });
  protected readonly status = signal('');
  protected readonly error = signal<string | null>(null);
  protected readonly toBlock = signal<AdminUser | null>(null);
  protected readonly busy = signal<string | null>(null);
  /** Rol elegido en el desplegable y aún no aplicado (WCAG 3.2.2: elegir no cambia nada por sí solo). */
  protected readonly pendingRole = signal<Record<string, 'user' | 'admin'>>({});
  protected readonly roleChange = signal<{ user: AdminUser; role: 'user' | 'admin' } | null>(null);
  protected readonly roleLabel = (r: 'user' | 'admin') =>
    r === 'admin' ? 'Administrador' : 'Usuario';
  protected readonly formatDate = formatDate;

  constructor() {
    this.searches.pipe(debounceTime(300), takeUntilDestroyed(inject(DestroyRef))).subscribe((q) => {
      this.q.set(q);
      void this.load(1);
    });
  }

  ngOnInit(): Promise<void> {
    return this.load(1);
  }

  protected isMe(u: AdminUser): boolean {
    return u.id === this.auth.user()?.id;
  }

  protected onSearch(e: Event): void {
    this.searches.next((e.target as HTMLInputElement).value.trim());
  }

  protected setFilter(kind: 'role' | 'blocked', e: Event): void {
    const value = (e.target as HTMLSelectElement).value;
    if (kind === 'role') this.role.set(value as UserQuery['role']);
    else this.blocked.set(value as UserQuery['blocked']);
    void this.load(1);
  }

  protected async load(page: number): Promise<void> {
    this.page.set(page);
    try {
      this.data.set(
        await this.api.users({ q: this.q(), role: this.role(), blocked: this.blocked(), page }),
      );
    } catch (err) {
      this.error.set(apiErrorMessage(err));
    }
  }

  protected askBlock(u: AdminUser): void {
    this.toBlock.set(u);
    const d = this.dialog().nativeElement;
    if (typeof d.showModal === 'function') d.showModal();
    else d.setAttribute('open', '');
  }

  protected closeDialog(): void {
    const d = this.dialog().nativeElement;
    if (typeof d.close === 'function' && d.open) d.close();
    else d.removeAttribute('open');
    this.toBlock.set(null);
  }

  protected async confirmBlock(): Promise<void> {
    const u = this.toBlock();
    this.closeDialog();
    if (u) await this.update(u, { blocked: true }, `${u.name} ha sido bloqueado.`);
  }

  protected unblock(u: AdminUser): Promise<void> {
    return this.update(u, { blocked: false }, `${u.name} ha sido desbloqueado.`);
  }

  protected pickRole(u: AdminUser, e: Event): void {
    const role = (e.target as HTMLSelectElement).value as 'user' | 'admin';
    this.pendingRole.update((p) => ({ ...p, [u.id]: role }));
  }

  protected selectedRole(u: AdminUser): 'user' | 'admin' {
    return this.pendingRole()[u.id] ?? u.role;
  }

  protected askRole(u: AdminUser): void {
    this.roleChange.set({ user: u, role: this.selectedRole(u) });
    const d = this.roleDialog().nativeElement;
    if (typeof d.showModal === 'function') d.showModal();
    else d.setAttribute('open', '');
  }

  protected closeRoleDialog(): void {
    const d = this.roleDialog().nativeElement;
    if (typeof d.close === 'function' && d.open) d.close();
    else d.removeAttribute('open');
    this.roleChange.set(null);
  }

  protected async confirmRole(): Promise<void> {
    const c = this.roleChange();
    this.closeRoleDialog();
    if (!c) return;
    await this.update(
      c.user,
      { role: c.role },
      `Rol de ${c.user.name} cambiado a ${this.roleLabel(c.role)}.`,
    );
    this.pendingRole.update((p) =>
      Object.fromEntries(Object.entries(p).filter(([id]) => id !== c.user.id)),
    );
  }

  private async update(
    u: AdminUser,
    patch: { blocked?: boolean; role?: 'user' | 'admin' },
    done: string,
  ): Promise<void> {
    this.busy.set(u.id);
    this.status.set('');
    this.error.set(null);
    try {
      const updated = await this.api.updateUser(u.id, patch);
      this.data.update((d) =>
        d ? { ...d, items: d.items.map((x) => (x.id === u.id ? updated : x)) } : d,
      );
      this.status.set(done);
    } catch (err) {
      this.error.set(apiErrorMessage(err));
      await this.load(this.page());
    } finally {
      this.busy.set(null);
    }
  }
}
