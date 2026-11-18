import { signal } from '@angular/core';
import { AuthService } from './core/auth/auth.service';
import type { PublicUser } from './core/auth/auth.models';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { App } from './app';
import { routes } from './app.routes';

describe('App (layout accesible)', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter(routes)],
    }).compileComponents();
  });

  function render() {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    document.body.appendChild(fixture.nativeElement);
    return fixture;
  }

  it('el primer elemento enfocable es el enlace "Saltar al contenido" que apunta a #contenido', () => {
    const el = render().nativeElement as HTMLElement;
    const first = el.querySelector('a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])');
    expect(first?.textContent?.trim()).toBe('Saltar al contenido');
    expect(first?.getAttribute('href')).toBe('#contenido');
  });

  it('existe un <main id="contenido"> y un <nav aria-label="Principal">', () => {
    const el = render().nativeElement as HTMLElement;
    expect(el.querySelector('main#contenido')).not.toBeNull();
    expect(el.querySelector('main#contenido')?.getAttribute('tabindex')).toBe('-1');
    expect(el.querySelector('nav[aria-label="Principal"]')).not.toBeNull();
    expect(el.querySelector('header')).not.toBeNull();
    expect(el.querySelector('footer')).not.toBeNull();
  });

  it('tras navegar a otra página, el foco pasa a <main>', async () => {
    const fixture = render();
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/');
    await router.navigateByUrl('/pagina-que-no-existe');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(document.activeElement?.id).toBe('contenido');
  });

  it('la portada tiene un único <h1>', async () => {
    const fixture = render();
    await TestBed.inject(Router).navigateByUrl('/');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('h1').length).toBe(1);
  });

  it('una ruta inexistente muestra "Página no encontrada"', async () => {
    const fixture = render();
    await TestBed.inject(Router).navigateByUrl('/no-existe');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('h1')?.textContent).toContain(
      'Página no encontrada',
    );
  });
});

describe('App (navegación según la sesión)', () => {
  const user = signal<PublicUser | null>(null);
  const logout = vi.fn(() => user.set(null));

  beforeEach(async () => {
    user.set(null);
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter(routes),
        {
          provide: AuthService,
          useValue: { user, isAdmin: () => user()?.role === 'admin', logout, token: () => null },
        },
      ],
    }).compileComponents();
  });

  const navText = (f: ReturnType<typeof TestBed.createComponent<App>>) =>
    (f.nativeElement as HTMLElement).querySelector('nav[aria-label="Principal"]')!.textContent!;

  it('sin sesión muestra "Iniciar sesión" y "Crear cuenta"', () => {
    const f = TestBed.createComponent(App);
    f.detectChanges();
    expect(navText(f)).toContain('Iniciar sesión');
    expect(navText(f)).toContain('Crear cuenta');
    expect(navText(f)).not.toContain('Administración');
  });

  it('un administrador ve "Mi cuenta", "Administración" y "Cerrar sesión"', () => {
    user.set({ id: '1', name: 'Ana', email: 'a@a.es', role: 'admin' });
    const f = TestBed.createComponent(App);
    f.detectChanges();
    expect(navText(f)).toContain('Mi cuenta');
    expect(navText(f)).toContain('Administración');
    expect(navText(f)).toContain('Cerrar sesión');
  });

  it('el layout incluye la región de estado del servidor', () => {
    const f = TestBed.createComponent(App);
    f.detectChanges();
    expect((f.nativeElement as HTMLElement).querySelector('app-server-status-banner [role="status"]')).not.toBeNull();
  });
});
