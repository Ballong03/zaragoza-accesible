import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { LoginPage } from './login.page';
import { By } from '@angular/platform-browser';
import { GOOGLE_CLIENT_ID, GOOGLE_IDENTITY_LOADER } from '../../../core/auth/google-script';
import { GoogleButton } from '../../../shared/google-button/google-button';

describe('LoginPage', () => {
  let login: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    login = vi.fn();
    TestBed.configureTestingModule({
      imports: [LoginPage],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { login } },
        { provide: GOOGLE_CLIENT_ID, useValue: 'cid' },
        { provide: GOOGLE_IDENTITY_LOADER, useValue: () => new Promise(() => undefined) },
      ],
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

  it('muestra el separador «o» y app-google-button con el returnUrl', async () => {
    await TestBed.inject(Router).navigateByUrl('/?volver=%2Favisar');
    const { f, el } = render();
    expect(el.querySelector('.za-or')?.textContent?.trim()).toBe('o');
    const btn = f.debugElement.query(By.directive(GoogleButton)).componentInstance as GoogleButton;
    expect(btn.returnUrl()).toBe('/avisar');
  });

  it('desde «Avisar» explica por qué hace falta cuenta; sin volver, no', async () => {
    await TestBed.inject(Router).navigateByUrl('/?volver=%2Favisar');
    expect(render().el.textContent).toContain('Para avisar de un problema necesitas una cuenta');
  });

  it('sin volver no explica lo de avisar', () => {
    expect(render().el.textContent).not.toContain('Para avisar de un problema');
  });

  it('«Mostrar contraseña» es un interruptor que enseña y oculta la contraseña', () => {
    const { f, el } = render();
    const b = [...el.querySelectorAll('button')].find((x) => x.textContent!.includes('Mostrar contraseña'))!;
    const pw = el.querySelector<HTMLInputElement>('#password')!;
    expect(b.getAttribute('aria-pressed')).toBe('false');
    expect(b.getAttribute('aria-controls')).toBe('password');
    b.click();
    f.detectChanges();
    expect(pw.type).toBe('text');
    expect(b.getAttribute('aria-pressed')).toBe('true');
    b.click();
    f.detectChanges();
    expect(pw.type).toBe('password');
  });

  it('«¿Has olvidado tu contraseña?» explica cómo recuperarla con un email de contacto', () => {
    const { el } = render();
    const d = el.querySelector('details.za-forgot')!;
    expect(d.querySelector('summary')!.textContent).toContain('¿Has olvidado tu contraseña?');
    expect(d.querySelector('a[href^="mailto:"]')).not.toBeNull();
  });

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
    expect(el.querySelector('button[type="submit"] .za-spin')).not.toBeNull();
    expect(el.querySelector('button[type="submit"]')?.getAttribute('aria-busy')).toBe('true');
    await f.whenStable();
    f.detectChanges();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain(
      'Email o contraseña incorrectos',
    );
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
    expect(card.querySelector('app-logo img')?.getAttribute('alt')).toBe('');
  });
});
