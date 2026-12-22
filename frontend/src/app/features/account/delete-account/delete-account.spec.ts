import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { AccountService } from '../../../core/account/account.service';
import { AuthService } from '../../../core/auth/auth.service';
import { DELETED_NOTICE, DeleteAccount } from './delete-account';

async function render(deleteAccount: (r: boolean) => Promise<void>) {
  const logout = vi.fn();
  const navigateByUrl = vi.fn(async () => true);
  const del = vi.fn(deleteAccount);
  TestBed.configureTestingModule({
    imports: [DeleteAccount],
    providers: [
      { provide: AccountService, useValue: { deleteAccount: del } },
      { provide: AuthService, useValue: { logout } },
      { provide: Router, useValue: { navigateByUrl } },
    ],
  });
  const f = TestBed.createComponent(DeleteAccount);
  document.body.appendChild(f.nativeElement);
  f.detectChanges();
  const el = f.nativeElement as HTMLElement;
  const button = (name: string) => [...el.querySelectorAll('button')].find((b) => b.textContent!.trim() === name)!;
  const settle = async () => {
    for (let i = 0; i < 5; i++) await Promise.resolve();
    f.detectChanges();
    await f.whenStable();
  };
  return { f, el, button, settle, logout, navigateByUrl, del };
}

describe('DeleteAccount', () => {
  it('pide confirmación; «Cancelar» no borra y devuelve el foco al botón', async () => {
    const { el, button, del, f } = await render(async () => undefined);
    const dialog = el.querySelector('dialog')!;
    button('Borrar mi cuenta').click();
    f.detectChanges();
    expect(dialog.hasAttribute('open')).toBe(true);
    expect(dialog.textContent).toContain('No se puede deshacer.');
    button('Cancelar').click();
    expect(dialog.hasAttribute('open')).toBe(false);
    expect(del).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(button('Borrar mi cuenta'));
  });

  it('confirmar borra (con los avisos si se marca), cierra la sesión y lleva al inicio con el aviso', async () => {
    const { el, button, settle, del, logout, navigateByUrl, f } = await render(async () => undefined);
    button('Borrar mi cuenta').click();
    f.detectChanges();
    const check = el.querySelector<HTMLInputElement>('#borrar-avisos')!;
    expect(check.checked).toBe(false);
    check.click();
    button('Sí, borrar mi cuenta').click();
    await settle();
    expect(del).toHaveBeenCalledWith(true);
    expect(logout).toHaveBeenCalled();
    expect(navigateByUrl).toHaveBeenCalledWith('/', { state: { notice: DELETED_NOTICE } });
  });

  it('si el servidor no deja (último administrador), lo explica en el diálogo y no cierra la sesión', async () => {
    const msg = 'Eres la única cuenta de administración: no se puede borrar sin dejar a otra persona como administradora.';
    const { el, button, settle, logout, f } = await render(() =>
      Promise.reject(new HttpErrorResponse({ status: 409, error: { error: msg } })),
    );
    button('Borrar mi cuenta').click();
    f.detectChanges();
    button('Sí, borrar mi cuenta').click();
    await settle();
    expect(el.querySelector('dialog [role="alert"]')!.textContent).toContain(msg);
    expect(el.querySelector('dialog')!.hasAttribute('open')).toBe(true);
    expect(logout).not.toHaveBeenCalled();
  });
});
