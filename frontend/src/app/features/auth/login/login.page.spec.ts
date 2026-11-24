import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { LoginPage } from './login.page';

describe('LoginPage', () => {
  let login: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    login = vi.fn();
    TestBed.configureTestingModule({
      imports: [LoginPage],
      providers: [provideRouter([]), { provide: AuthService, useValue: { login } }],
    });
  });

  function render() {
    const f = TestBed.createComponent(LoginPage);
    f.detectChanges();
    return { f, el: f.nativeElement as HTMLElement };
  }
  function fill(el: HTMLElement, email: string, password: string) {
    const e = el.querySelector<HTMLInputElement>('#email')!;
    const p = el.querySelector<HTMLInputElement>('#password')!;
    e.value = email;
    e.dispatchEvent(new Event('input'));
    p.value = password;
    p.dispatchEvent(new Event('input'));
  }

  it('cada input tiene un <label> asociado y su autocomplete', () => {
    const { el } = render();
    for (const [id, ac] of [
      ['email', 'email'],
      ['password', 'current-password'],
    ]) {
      expect(el.querySelector(`label[for="${id}"]`)).not.toBeNull();
      expect(el.querySelector(`#${id}`)?.getAttribute('autocomplete')).toBe(ac);
    }
    expect(el.querySelectorAll('h1').length).toBe(1);
  });

  it('muestra errores de campo enlazados con aria-describedby si se envía vacío', () => {
    const { f, el } = render();
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    f.detectChanges();
    const email = el.querySelector('#email')!;
    const describedBy = email.getAttribute('aria-describedby')!;
    expect(email.getAttribute('aria-invalid')).toBe('true');
    expect(el.querySelector(`#${describedBy}`)?.textContent).toContain('Introduce tu email');
    expect(login).not.toHaveBeenCalled();
  });

  it('muestra el error del servidor en role="alert" y rehabilita el botón', async () => {
    login.mockRejectedValue(
      new HttpErrorResponse({ status: 401, error: { error: 'Email o contraseña incorrectos' } }),
    );
    const { f, el } = render();
    fill(el, 'ana@mail.com', 'mala-clave');
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    f.detectChanges();
    expect(el.querySelector('button[type="submit"]')?.textContent).toContain('Entrando…');
    await f.whenStable();
    f.detectChanges();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Email o contraseña incorrectos');
    const btn = el.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    expect(btn.disabled).toBe(false);
    expect(btn.textContent).toContain('Entrar');
  });

  it('si el servidor no responde muestra un mensaje de conexión', async () => {
    login.mockRejectedValue(new HttpErrorResponse({ status: 0 }));
    const { f, el } = render();
    fill(el, 'ana@mail.com', 'clave-larga');
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await f.whenStable();
    f.detectChanges();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('No se puede conectar');
  });

  it('tras el login vuelve a la URL de "volver"', async () => {
    login.mockResolvedValue(undefined);
    const router = TestBed.inject(Router);
    const nav = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    await router.navigateByUrl('/?volver=%2Fcuenta').catch(() => undefined);
    nav.mockClear();
    const { f, el } = render();
    fill(el, 'ana@mail.com', 'clave-larga');
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await f.whenStable();
    expect(login).toHaveBeenCalledWith('ana@mail.com', 'clave-larga');
    expect(nav).toHaveBeenCalled();
  });

  it('el formulario va en una .za-card con el logotipo decorativo encima', () => {
    const el = render().el;
    const card = el.querySelector('.za-card')!;
    expect(card).not.toBeNull();
    expect(card.querySelector('form')).not.toBeNull();
    expect(card.querySelector('app-logo svg')?.getAttribute('aria-hidden')).toBe('true');
  });
});
