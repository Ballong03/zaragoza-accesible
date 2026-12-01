import { HttpErrorResponse } from '@angular/common/http';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { EvaluatorAccessPage } from './evaluator-access.page';

@Component({ template: 'admin' })
class AdminStub {}

describe('EvaluatorAccessPage', () => {
  function setup(impl: (key: string) => Promise<unknown>) {
    const loginAsEvaluator = vi.fn(impl);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'acceso-evaluador', component: EvaluatorAccessPage },
          { path: 'admin', component: AdminStub },
        ]),
        { provide: AuthService, useValue: { loginAsEvaluator } },
      ],
    });
    return loginAsEvaluator;
  }
  async function open(url: string) {
    const router = TestBed.inject(Router);
    await router.navigateByUrl(url);
    const f = TestBed.createComponent(EvaluatorAccessPage);
    f.detectChanges();
    for (let i = 0; i < 3; i++) {
      await f.whenStable();
      await new Promise((r) => setTimeout(r));
      f.detectChanges();
    }
    return { f, el: f.nativeElement as HTMLElement, router };
  }

  it('con la clave entra y va a /admin, sin dejar la clave en la dirección', async () => {
    const login = setup(async () => ({}));
    const { router } = await open('/acceso-evaluador#clave=abc');
    expect(login).toHaveBeenCalledWith('abc');
    expect(router.url).toBe('/admin');
  });

  it('si el servidor lo rechaza muestra el mensaje y un enlace a Iniciar sesión', async () => {
    setup(async () => {
      throw new HttpErrorResponse({ status: 410, error: { error: 'Este enlace de acceso ha caducado.' } });
    });
    const { el, router } = await open('/acceso-evaluador#clave=abc');
    expect(el.querySelector('[role="alert"]')!.textContent).toContain('Este enlace de acceso ha caducado.');
    expect(el.querySelector('a[href="/login"]')).not.toBeNull();
    expect(router.url).toBe('/acceso-evaluador');
  });

  it('respeta los símbolos de la clave (+ / =) tal como los genera Render', async () => {
    const login = setup(async () => ({}));
    await open('/acceso-evaluador#clave=ab+c/d=e');
    expect(login).toHaveBeenCalledWith('ab+c/d=e');
  });

  it('una clave con «%» mal formado se trata como enlace no válido', async () => {
    const login = setup(async () => ({}));
    const { el } = await open('/acceso-evaluador#clave=%E0%A4%A');
    expect(login).not.toHaveBeenCalled();
    expect(el.querySelector('[role="alert"]')!.textContent).toContain('Enlace de acceso no válido.');
  });

  it('sin clave no llama al servidor y dice que el enlace no es válido', async () => {
    const login = setup(async () => ({}));
    const { el } = await open('/acceso-evaluador');
    expect(login).not.toHaveBeenCalled();
    expect(el.querySelector('[role="alert"]')!.textContent).toContain('Enlace de acceso no válido.');
  });
});
