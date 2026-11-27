import { TestBed } from '@angular/core/testing';
import { SkeletonList } from './skeleton-list';

describe('SkeletonList', () => {
  function render(rows?: number) {
    const f = TestBed.createComponent(SkeletonList);
    if (rows !== undefined) f.componentRef.setInput('rows', rows);
    f.detectChanges();
    return f.nativeElement as HTMLElement;
  }

  it('pinta 3 filas por defecto y n con rows', () => {
    expect(render().querySelectorAll('.za-skeleton__row')).toHaveLength(3);
    TestBed.resetTestingModule();
    expect(render(5).querySelectorAll('.za-skeleton__row')).toHaveLength(5);
  });

  it('lleva un texto oculto «Cargando…», aria-busy y las filas aria-hidden', () => {
    const el = render();
    expect(el.querySelector('.visually-hidden')?.textContent?.trim()).toBe('Cargando…');
    expect(el.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(el.querySelector('.za-skeleton__rows')?.getAttribute('aria-hidden')).toBe('true');
  });
});
