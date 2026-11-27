import { TestBed } from '@angular/core/testing';
import { Spinner } from './spinner';

describe('Spinner', () => {
  it('es decorativo', () => {
    const f = TestBed.createComponent(Spinner);
    f.detectChanges();
    expect((f.nativeElement as HTMLElement).querySelector('.za-spin')?.getAttribute('aria-hidden')).toBe('true');
  });
});
