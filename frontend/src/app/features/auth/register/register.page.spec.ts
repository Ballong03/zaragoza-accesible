import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { RegisterPage } from './register.page';
import { By } from '@angular/platform-browser';
import { GOOGLE_CLIENT_ID, GOOGLE_IDENTITY_LOADER } from '../../../core/auth/google-script';
import { GoogleButton } from '../../../shared/google-button/google-button';

describe('RegisterPage', () => {
  let register: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    register = vi.fn();
    TestBed.configureTestingModule({
      imports: [RegisterPage],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { register } },
        { provide: GOOGLE_CLIENT_ID, useValue: 'cid' },
        { provide: GOOGLE_IDENTITY_LOADER, useValue: () => new Promise(() => undefined) },
      ],
    });
  });
  const render = () => {
    const f = TestBed.createComponent(RegisterPage);
    f.detectChanges();
    return { f, el: f.nativeElement as HTMLElement };
  };
  const set = (el: HTMLElement, id: string, v: string) => {
    const i = el.querySelector<HTMLInputElement>(`#${id}`)!;
    i.value = v;
    i.dispatchEvent(new Event('input'));
  };

  it('muestra el separador «o», app-google-button hacia /cuenta y la nota de Google', () => {
    const { f, el } = render();
    expect(el.querySelector('.za-or')?.textContent?.trim()).toBe('o');
    const btn = f.debugElement.query(By.directive(GoogleButton)).componentInstance as GoogleButton;
    expect(btn.returnUrl()).toBe('/cuenta');
    expect(el.textContent).toContain(
      'Al continuar con Google se crea tu cuenta con tu nombre y tu email de Google',
    );
  });

  it('cada input tiene label y autocomplete', () => {
    const { el } = render();
    for (const [id, ac] of [
      ['name', 'name'],
      ['email', 'email'],
      ['password', 'new-password'],
    ]) {
      expect(el.querySelector(`label[for="${id}"]`)).not.toBeNull();
      expect(el.querySelector(`#${id}`)?.getAttribute('autocomplete')).toBe(ac);
    }
  });

  it('exige una contraseña de al menos 8 caracteres antes de enviar', () => {
    const { f, el } = render();
    set(el, 'name', 'Ana');
    set(el, 'email', 'ana@mail.com');
    set(el, 'password', 'corta');
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    f.detectChanges();
    expect(el.textContent).toContain('al menos 8 caracteres');
    expect(register).not.toHaveBeenCalled();
  });

  it('mientras crea la cuenta, el botón muestra el círculo y aria-busy', () => {
    register.mockReturnValue(new Promise(() => undefined));
    const { f, el } = render();
    set(el, 'name', 'Ana');
    set(el, 'email', 'ana@mail.com');
    set(el, 'password', 'contraseña1');
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    f.detectChanges();
    const btn = el.querySelector('button[type="submit"]')!;
    expect(btn.textContent).toContain('Creando cuenta…');
    expect(btn.querySelector('.za-spin')).not.toBeNull();
    expect(btn.getAttribute('aria-busy')).toBe('true');
  });

  it('muestra el 409 del servidor en role="alert" y rehabilita el botón', async () => {
    register.mockRejectedValue(
      new HttpErrorResponse({
        status: 409,
        error: { error: 'Ya existe una cuenta con ese email' },
      }),
    );
    const { f, el } = render();
    set(el, 'name', 'Ana');
    set(el, 'email', 'ana@mail.com');
    set(el, 'password', 'contraseña1');
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await f.whenStable();
    f.detectChanges();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Ya existe una cuenta');
    expect(el.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled).toBe(false);
  });

  it('el formulario va en una .za-card con el logotipo decorativo encima', () => {
    const el = render().el;
    const card = el.querySelector('.za-card')!;
    expect(card).not.toBeNull();
    expect(card.querySelector('form')).not.toBeNull();
    expect(card.querySelector('app-logo img')?.getAttribute('alt')).toBe('');
  });
});
