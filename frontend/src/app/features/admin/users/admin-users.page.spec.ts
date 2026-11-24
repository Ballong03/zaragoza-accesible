import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AdminApiService } from '../../../core/admin/admin-api.service';
import type { AdminUser } from '../../../core/admin/admin.models';
import { AuthService } from '../../../core/auth/auth.service';
import { AdminUsersPage } from './admin-users.page';

const me: AdminUser = {
  id: 'me',
  name: 'Diego',
  email: 'diego@mail.com',
  role: 'admin',
  blocked: false,
  createdAt: '2026-11-20T10:00:00Z',
  reportsSent: 0,
  reportsAccepted: 0,
  rejectedReports: 0,
};
const ana: AdminUser = {
  ...me,
  id: 'u1',
  name: 'Ana',
  email: 'ana@mail.com',
  role: 'user',
  reportsSent: 3,
  reportsAccepted: 2,
  rejectedReports: 1,
};

function setup(over: Partial<Record<string, unknown>> = {}) {
  const api = {
    users: vi.fn(async () => ({ items: [me, ana], total: 45, page: 1, pageSize: 20 })),
    updateUser: vi.fn(async (_id: string, patch: object) => ({ ...ana, ...patch })),
    ...over,
  };
  TestBed.configureTestingModule({
    imports: [AdminUsersPage],
    providers: [
      provideRouter([]),
      { provide: AdminApiService, useValue: api },
      {
        provide: AuthService,
        useValue: {
          user: signal({ id: 'me', name: 'Diego', email: 'diego@mail.com', role: 'admin' }),
        },
      },
    ],
  });
  return api;
}
async function settle(f: ReturnType<typeof TestBed.createComponent<AdminUsersPage>>) {
  for (let i = 0; i < 3; i++) {
    f.detectChanges();
    await f.whenStable();
    await new Promise((r) => setTimeout(r));
  }
  f.detectChanges();
}
async function render() {
  const f = TestBed.createComponent(AdminUsersPage);
  document.body.appendChild(f.nativeElement);
  await settle(f);
  const el = f.nativeElement as HTMLElement;
  const row = (name: string) =>
    [...el.querySelectorAll('tbody tr')].find((r) => r.textContent!.includes(name))!;
  return { f, el, row, settle: () => settle(f) };
}

describe('AdminUsersPage', () => {
  it('lista usuarios en una tabla con caption y cabeceras', async () => {
    setup();
    const { el, row } = await render();
    // La navegación la pinta AdminShell, no cada página.
    expect(el.querySelector('nav[aria-label="Administración"]')).toBeNull();
    expect(el.querySelector('h1')?.textContent).toContain('Usuarios');
    expect(el.querySelector('table caption')).not.toBeNull();
    expect(
      [...el.querySelectorAll('thead th[scope="col"]')].map((t) => t.textContent!.trim()),
    ).toEqual(['Nombre', 'Email', 'Rol', 'Estado', 'Avisos', 'Acciones']);
    expect(row('Ana').textContent).toContain('3 / 2 / 1');
    expect(el.textContent).toContain('Página 1 de 3');
  });

  it('buscar espera 300 ms y pide q', async () => {
    const api = setup();
    const { el, f } = await render();
    vi.useFakeTimers();
    const input = el.querySelector<HTMLInputElement>('#buscar-usuario')!;
    input.value = 'ana';
    input.dispatchEvent(new Event('input'));
    f.detectChanges();
    vi.advanceTimersByTime(299);
    expect(api.users).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    vi.useRealTimers();
    expect(api.users).toHaveBeenLastCalledWith(expect.objectContaining({ q: 'ana', page: 1 }));
  });

  it('Bloquear pide confirmación y llama a updateUser con {blocked:true}', async () => {
    const api = setup();
    const { el, row, settle } = await render();
    [...row('Ana').querySelectorAll('button')]
      .find((b) => b.textContent!.trim() === 'Bloquear')!
      .click();
    await settle();
    const dialog = el.querySelector('dialog[aria-labelledby="bloquear-titulo"]')!;
    expect(dialog.hasAttribute('open')).toBe(true);
    expect(dialog.textContent).toContain(
      '¿Bloquear a Ana? No podrá iniciar sesión ni enviar avisos.',
    );
    [...dialog.querySelectorAll('button')]
      .find((b) => b.textContent!.includes('Sí, bloquear'))!
      .click();
    await settle();
    expect(api.updateUser).toHaveBeenCalledWith('u1', { blocked: true });
    expect(el.querySelector('[role="status"]')?.textContent).toContain('Ana ha sido bloqueado.');
  });

  it('elegir un rol no cambia nada hasta pulsar "Cambiar rol" y confirmar', async () => {
    const api = setup();
    const { el, row, settle } = await render();
    const sel = row('Ana').querySelector<HTMLSelectElement>('select')!;
    expect(sel.getAttribute('aria-label')).toBe('Rol de Ana');
    sel.value = 'admin';
    sel.dispatchEvent(new Event('change'));
    await settle();
    expect(api.updateUser).not.toHaveBeenCalled();
    const apply = [...row('Ana').querySelectorAll('button')].find((b) =>
      b.textContent!.includes('Cambiar rol'),
    )!;
    expect(apply.disabled).toBe(false);
    apply.click();
    await settle();
    const dialog = [...el.querySelectorAll('dialog')].find((d) => d.hasAttribute('open'))!;
    expect(dialog.textContent).toContain('¿Cambiar el rol de Ana a Administrador?');
    [...dialog.querySelectorAll('button')]
      .find((b) => b.textContent!.includes('Sí, cambiar'))!
      .click();
    await settle();
    expect(api.updateUser).toHaveBeenCalledWith('u1', { role: 'admin' });
  });

  it('la fila propia tiene los controles deshabilitados y "(tú)"', async () => {
    setup();
    const { row } = await render();
    const mine = row('Diego');
    expect(mine.textContent).toContain('(tú)');
    expect([...mine.querySelectorAll<HTMLButtonElement>('button')].every((b) => b.disabled)).toBe(
      true,
    );
    expect(mine.querySelector<HTMLSelectElement>('select')!.disabled).toBe(true);
  });

  it('un 409 se muestra en role=alert', async () => {
    setup({
      updateUser: vi.fn(async () => {
        throw new HttpErrorResponse({
          status: 409,
          error: { error: 'Debe quedar al menos un administrador activo.' },
        });
      }),
    });
    const { el, row, settle } = await render();
    const sel = row('Ana').querySelector<HTMLSelectElement>('select')!;
    sel.value = 'admin';
    sel.dispatchEvent(new Event('change'));
    await settle();
    [...row('Ana').querySelectorAll('button')]
      .find((b) => b.textContent!.includes('Cambiar rol'))!
      .click();
    await settle();
    const dialog = [...el.querySelectorAll('dialog')].find((d) => d.hasAttribute('open'))!;
    [...dialog.querySelectorAll('button')]
      .find((b) => b.textContent!.includes('Sí, cambiar'))!
      .click();
    await settle();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain(
      'Debe quedar al menos un administrador activo.',
    );
  });

  it('paginación: Siguiente pide page=2; Anterior deshabilitado en la 1', async () => {
    const api = setup();
    const { el, settle } = await render();
    const btn = (t: string) =>
      [...el.querySelectorAll('button')].find((b) => b.textContent!.trim() === t)!;
    expect(btn('Anterior').disabled).toBe(true);
    btn('Siguiente').click();
    await settle();
    expect(api.users).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }));
  });

  it('el estado de la cuenta es una píldora: Activo en verde', async () => {
    setup();
    const { row } = await render();
    const pill = row('Ana').querySelector('.za-pill')!;
    expect(pill.textContent!.trim()).toBe('Activo');
    expect(pill.classList.contains('za-pill--verde')).toBe(true);
  });
});
