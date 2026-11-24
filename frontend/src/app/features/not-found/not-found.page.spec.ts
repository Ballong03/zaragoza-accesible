import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NotFoundPage } from './not-found.page';

describe('NotFoundPage', () => {
  it('explica el error y ofrece "Volver al mapa" y "Avisar de un problema"', () => {
    TestBed.configureTestingModule({ imports: [NotFoundPage], providers: [provideRouter([])] });
    const f = TestBed.createComponent(NotFoundPage);
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    expect(el.querySelector('h1')?.textContent).toContain('Página no encontrada');
    const links = [...el.querySelectorAll('a')].map((a) => [a.textContent!.trim(), a.getAttribute('href')]);
    expect(links).toEqual([
      ['Volver al mapa', '/'],
      ['Avisar de un problema', '/avisar'],
    ]);
  });
});
