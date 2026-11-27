import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { routes } from '../../app.routes';
import { PrivacyPage } from './privacy.page';

describe('PrivacyPage', () => {
  function render() {
    TestBed.configureTestingModule({ imports: [PrivacyPage], providers: [provideRouter([])] });
    const f = TestBed.createComponent(PrivacyPage);
    f.detectChanges();
    return f.nativeElement as HTMLElement;
  }

  it('tiene un único h1 y explica qué datos se guardan, de Google y de Gemini', () => {
    const el = render();
    expect(el.querySelectorAll('h1')).toHaveLength(1);
    expect(el.querySelector('h1')!.textContent).toContain('Política de privacidad');
    const t = el.textContent!;
    for (const s of ['Google', 'Gemini', 'perfil de movilidad', 'fotos', 'No vendemos', 'borrar']) {
      expect(t).toContain(s);
    }
  });

  it('explica que al borrar la cuenta los avisos quedan sin datos de la persona', () => {
    expect(render().textContent).toContain('Tus avisos quedan sin ningún dato tuyo');
  });

  it('da un email de contacto como enlace mailto', () => {
    const a = render().querySelector<HTMLAnchorElement>('a[href^="mailto:"]');
    expect(a?.getAttribute('href')).toBe('mailto:diegoballonga@gmail.com');
  });

  it('está en la ruta /privacidad con su título', () => {
    const r = routes.find((x) => x.path === 'privacidad');
    expect(r?.component).toBe(PrivacyPage);
    expect(r?.title).toBe('Política de privacidad · Zaragoza a Paso');
  });
});
