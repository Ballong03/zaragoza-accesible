import { TestBed } from '@angular/core/testing';
import { THEME_KEY, ThemeService } from './theme.service';

describe('ThemeService', () => {
  const realMatchMedia = globalThis.matchMedia;
  afterEach(() => {
    localStorage.removeItem(THEME_KEY);
    globalThis.matchMedia = realMatchMedia;
    document.documentElement.removeAttribute('data-bs-theme');
  });
  const darkSystem = (dark: boolean) => {
    globalThis.matchMedia = ((q: string) => ({
      matches: dark && q.includes('dark'),
      addEventListener: (_: string, cb: (e: { matches: boolean }) => void) => (onChange = cb),
    })) as unknown as typeof matchMedia;
  };
  let onChange: ((e: { matches: boolean }) => void) | null = null;
  const make = () => {
    TestBed.resetTestingModule();
    const s = TestBed.inject(ThemeService);
    TestBed.tick();
    return s;
  };

  it('sin elección guardada sigue al sistema', () => {
    darkSystem(true);
    expect(make().theme()).toBe('dark');
    expect(document.documentElement.getAttribute('data-bs-theme')).toBe('dark');
    darkSystem(false);
    expect(make().theme()).toBe('light');
  });

  it('sin elección, si el sistema cambia con la página abierta, cambia también; con elección, no', () => {
    darkSystem(false);
    const s = make();
    onChange!({ matches: true });
    expect(s.theme()).toBe('dark');
    s.toggle();
    onChange!({ matches: true });
    expect(s.theme()).toBe('light');
  });

  it('lo elegido se guarda y manda sobre el sistema', () => {
    darkSystem(true);
    const s = make();
    s.toggle();
    TestBed.tick();
    expect(s.theme()).toBe('light');
    expect(localStorage.getItem(THEME_KEY)).toBe('light');
    expect(document.documentElement.getAttribute('data-bs-theme')).toBe('light');
    expect(make().theme()).toBe('light');
  });
});
