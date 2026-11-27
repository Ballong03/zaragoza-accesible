import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import {
  GOOGLE_CLIENT_ID,
  GOOGLE_IDENTITY_LOADER,
  type GoogleAccountsId,
} from '../../core/auth/google-script';
import { GoogleButton } from './google-button';

describe('GoogleButton', () => {
  let loginWithGoogle: ReturnType<typeof vi.fn>;
  let callback: ((r: { credential: string }) => void) | undefined;
  let gsi: GoogleAccountsId;

  function setup(o: { clientId?: string; loader?: () => Promise<GoogleAccountsId> } = {}) {
    loginWithGoogle = vi.fn().mockResolvedValue(undefined);
    callback = undefined;
    gsi = {
      initialize: vi.fn((cfg) => {
        callback = cfg.callback;
      }),
      renderButton: vi.fn((el: HTMLElement) => {
        el.innerHTML = '<div role="button">Continuar con Google</div>';
      }),
    };
    TestBed.configureTestingModule({
      imports: [GoogleButton],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { loginWithGoogle } },
        { provide: GOOGLE_CLIENT_ID, useValue: o.clientId ?? 'cid.apps.googleusercontent.com' },
        { provide: GOOGLE_IDENTITY_LOADER, useValue: o.loader ?? (() => Promise.resolve(gsi)) },
      ],
    });
  }

  async function render(returnUrl = '/avisar') {
    const f = TestBed.createComponent(GoogleButton);
    f.componentRef.setInput('returnUrl', returnUrl);
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
    return { f, el: f.nativeElement as HTMLElement };
  }

  it('sin googleClientId no pinta nada', async () => {
    const loader = vi.fn();
    setup({ clientId: '', loader });
    const { el } = await render();
    expect(el.textContent!.trim()).toBe('');
    expect(loader).not.toHaveBeenCalled();
  });

  it('inicializa con el client_id y pinta el botón con continue_with, es, outline, large', async () => {
    setup();
    const { el } = await render();
    expect(gsi.initialize).toHaveBeenCalledWith(
      expect.objectContaining({ client_id: 'cid.apps.googleusercontent.com' }),
    );
    expect(gsi.renderButton).toHaveBeenCalledWith(
      expect.any(HTMLElement),
      expect.objectContaining({
        text: 'continue_with',
        locale: 'es',
        theme: 'outline',
        size: 'large',
      }),
    );
    expect(el.textContent).toContain('o');
    expect(el.querySelector('[role="button"]')?.textContent).toBe('Continuar con Google');
  });

  it('al recibir el credential llama a loginWithGoogle y navega al returnUrl', async () => {
    setup();
    const { f } = await render('/avisar');
    const nav = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    callback!({ credential: 'tok' });
    await f.whenStable();
    expect(loginWithGoogle).toHaveBeenCalledWith('tok');
    expect(nav).toHaveBeenCalledWith('/avisar');
  });

  it('un error del servidor se muestra en role=alert', async () => {
    setup();
    loginWithGoogle.mockRejectedValue(
      new HttpErrorResponse({
        status: 409,
        error: { error: 'Este email ya está unido a otra cuenta de Google.' },
      }),
    );
    const { f, el } = await render();
    const nav = vi.spyOn(TestBed.inject(Router), 'navigateByUrl');
    callback!({ credential: 'tok' });
    await f.whenStable();
    f.detectChanges();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain(
      'Este email ya está unido a otra cuenta de Google.',
    );
    expect(nav).not.toHaveBeenCalled();
  });

  it('si el script no carga, role=alert «No se ha podido cargar el botón de Google.»', async () => {
    setup({ loader: () => Promise.reject(new Error('bloqueado')) });
    const { el } = await render();
    expect(el.querySelector('[role="alert"]')?.textContent?.trim()).toBe(
      'No se ha podido cargar el botón de Google.',
    );
  });

  it('si el usuario cierra Google sin elegir cuenta no pasa nada', async () => {
    setup();
    const { el } = await render();
    // Google no llama al callback si se cierra el desplegable.
    expect(loginWithGoogle).not.toHaveBeenCalled();
    expect(el.querySelector('[role="alert"]')).toBeNull();
  });

  it('muestra la nota si se le pasa', async () => {
    setup();
    const f = TestBed.createComponent(GoogleButton);
    f.componentRef.setInput('note', 'Al continuar con Google se crea tu cuenta');
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
    expect((f.nativeElement as HTMLElement).textContent).toContain(
      'Al continuar con Google se crea tu cuenta',
    );
  });
});
