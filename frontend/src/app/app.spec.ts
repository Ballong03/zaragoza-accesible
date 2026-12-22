import { signal } from '@angular/core';
import { AuthService } from './core/auth/auth.service';
import type { PublicUser } from './core/auth/auth.models';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { App } from './app';
import { routes } from './app.routes';

describe('App (layout accesible)', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting()],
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

  it('el mapa usa el layout de página completa y el resto de páginas el contenedor', async () => {
    const fixture = render();
    const router = TestBed.inject(Router);
    const main = (fixture.nativeElement as HTMLElement).querySelector('main')!;
    await router.navigateByUrl('/');
    fixture.detectChanges();
    expect(main.classList.contains('container')).toBe(false);
    expect(main.classList.contains('za-main--full')).toBe(true);
    await router.navigateByUrl('/login');
    fixture.detectChanges();
    expect(main.classList.contains('container')).toBe(true);
    expect(main.classList.contains('za-main--full')).toBe(false);
  });

  it('la portada tiene un único <h1>', async () => {
    const fixture = render();
    await TestBed.inject(Router).navigateByUrl('/');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('h1').length).toBe(1);
  });

  it('la cabecera tiene el botón «Modo oscuro» (aria-pressed) que cambia el tema de la página', () => {
    localStorage.removeItem('za_tema');
    const f = render();
    const el = f.nativeElement as HTMLElement;
    const b = [...el.querySelectorAll('button')].find((x) => x.textContent!.trim() === 'Modo oscuro')!;
    expect(b.closest('nav[aria-label="Principal"]')).not.toBeNull();
    const before = b.getAttribute('aria-pressed');
    b.click();
    f.detectChanges();
    expect(b.getAttribute('aria-pressed')).toBe(before === 'true' ? 'false' : 'true');
    expect(document.documentElement.getAttribute('data-bs-theme')).toBe(before === 'true' ? 'light' : 'dark');
    localStorage.removeItem('za_tema');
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

  it('la cabecera tiene el enlace «Avisos» a /avisos justo después de «Mapa»', () => {
    const f = TestBed.createComponent(App);
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    const links = [...el.querySelectorAll('nav[aria-label="Principal"] a')].map((a) => [a.textContent!.trim(), a.getAttribute('href')]);
    const i = links.findIndex(([t]) => t === 'Mapa');
    expect(links[i + 1]).toEqual(['Avisos', '/avisos']);
  });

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

  it('sin sesión muestra "Avisar de un problema" enlazando a /avisar', () => {
    const f = TestBed.createComponent(App);
    f.detectChanges();
    const a = [...(f.nativeElement as HTMLElement).querySelectorAll<HTMLAnchorElement>('nav[aria-label="Principal"] a')].find(
      (x) => x.textContent!.trim() === 'Avisar de un problema',
    );
    expect(a?.getAttribute('href')).toMatch(/\/avisar$/);
  });

  it('el logotipo es decorativo (alt vacío) y el enlace dice «Zaragoza a Paso» con el eslogan', () => {
    const f = TestBed.createComponent(App);
    f.detectChanges();
    const brand = (f.nativeElement as HTMLElement).querySelector('header a')!;
    const img = brand.querySelector<HTMLImageElement>('app-logo img')!;
    expect(img.getAttribute('src')).toBe('brand/logo-mark.png');
    expect(img.getAttribute('alt')).toBe('');
    expect(brand.querySelector('.za-brand__name')?.textContent?.trim()).toBe('Zaragoza a Paso');
    expect(brand.querySelector('.za-brand__slogan')?.textContent?.trim()).toBe('Navegación urbana inclusiva');
  });

  describe('menú móvil', () => {
    function renderAttached() {
      const f = TestBed.createComponent(App);
      f.detectChanges();
      document.body.appendChild(f.nativeElement);
      const el = f.nativeElement as HTMLElement;
      const toggle = el.querySelector<HTMLButtonElement>('#menu-toggle')!;
      return { f, el, toggle };
    }

    it('el botón Menú alterna aria-expanded y controla el nav', () => {
      const { f, toggle } = renderAttached();
      expect(toggle.textContent!.trim()).toBe('Menú');
      expect(toggle.getAttribute('aria-controls')).toBe('nav-principal');
      expect(toggle.getAttribute('aria-expanded')).toBe('false');
      toggle.click();
      f.detectChanges();
      expect(toggle.getAttribute('aria-expanded')).toBe('true');
      toggle.click();
      f.detectChanges();
      expect(toggle.getAttribute('aria-expanded')).toBe('false');
    });

    it('el menú se cierra al navegar', async () => {
      const { f, toggle } = renderAttached();
      toggle.click();
      f.detectChanges();
      await TestBed.inject(Router).navigateByUrl('/login');
      f.detectChanges();
      expect(toggle.getAttribute('aria-expanded')).toBe('false');
    });

    // La vuelta del foco se prueba en e2e con viewport de móvil: aquí (1024 px) el botón está oculto.
    it('Escape cierra el menú', () => {
      const { f, el, toggle } = renderAttached();
      toggle.click();
      f.detectChanges();
      el.querySelector('#nav-principal')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      f.detectChanges();
      expect(toggle.getAttribute('aria-expanded')).toBe('false');
    });
  });

  it('los títulos de página usan el nuevo nombre', async () => {
    const { routes: r } = await import('./app.routes');
    const titles = r.map((x) => x.title).filter((t): t is string => typeof t === 'string');
    expect(titles.length).toBeGreaterThan(3);
    for (const t of titles) {
      expect(t).toContain('Zaragoza a Paso');
      expect(t).not.toContain('Zaragoza Accesible');
    }
  });
});
