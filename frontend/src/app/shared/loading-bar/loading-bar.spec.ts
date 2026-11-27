import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { LoadingService } from '../../core/api/loading';
import { LoadingBar } from './loading-bar';

describe('LoadingBar', () => {
  it('solo se pinta mientras hay carga y es decorativa', () => {
    const active = signal(false);
    TestBed.configureTestingModule({
      imports: [LoadingBar],
      providers: [{ provide: LoadingService, useValue: { active } }],
    });
    const f = TestBed.createComponent(LoadingBar);
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    expect(el.querySelector('.za-loading-bar')).toBeNull();
    active.set(true);
    f.detectChanges();
    const bar = el.querySelector('.za-loading-bar')!;
    expect(bar.getAttribute('aria-hidden')).toBe('true');
  });
});
