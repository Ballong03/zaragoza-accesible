import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { StartupService, type StartupState } from '../../core/startup/startup.service';
import { StartupScreen } from './startup-screen';

describe('StartupScreen', () => {
  const state = signal<StartupState>('waiting');
  const canSkip = signal(false);
  const skip = vi.fn();
  const retry = vi.fn();

  function render() {
    TestBed.configureTestingModule({
      imports: [StartupScreen],
      providers: [
        {
          provide: StartupService,
          useValue: {
            state,
            visible: computed(() => state() !== 'ready'),
            leaving: signal(false),
            message: signal('Preparando el mapa de Zaragoza…'),
            progress: signal(42),
            canSkip,
            skip,
            retry,
          },
        },
      ],
    });
    const f = TestBed.createComponent(StartupScreen);
    f.detectChanges();
    return { f, el: f.nativeElement as HTMLElement };
  }
  beforeEach(() => {
    state.set('waiting');
    canSkip.set(false);
    skip.mockReset();
    retry.mockReset();
  });

  it('pinta mensaje, texto fijo y progressbar con aria-valuenow', () => {
    const { el } = render();
    expect(el.textContent).toContain('Preparando el mapa de Zaragoza…');
    expect(el.textContent).toContain('La primera visita puede tardar hasta un minuto');
    const bar = el.querySelector('[role="progressbar"]')!;
    expect(bar.getAttribute('aria-valuenow')).toBe('42');
    expect(bar.getAttribute('aria-valuetext')).toBe('Cargando');
  });

  it('el botón «Ver el mapa mientras tanto» solo aparece con canSkip y llama a skip()', () => {
    const { f, el } = render();
    const find = () =>
      [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Ver el mapa mientras tanto');
    expect(find()).toBeUndefined();
    canSkip.set(true);
    f.detectChanges();
    find()!.click();
    expect(skip).toHaveBeenCalled();
  });

  it('en down muestra el error y «Reintentar»', () => {
    state.set('down');
    const { el } = render();
    expect(el.textContent).toContain('No se puede conectar con el servidor.');
    const buttons = [...el.querySelectorAll('button')].map((b) => b.textContent?.trim());
    expect(buttons).toEqual(['Reintentar', 'Ver el mapa mientras tanto']);
    el.querySelector('button')!.click();
    expect(retry).toHaveBeenCalled();
  });

  it('los mensajes rotativos llevan aria-hidden', () => {
    const { el } = render();
    const msg = [...el.querySelectorAll('[aria-hidden="true"]')].find((n) =>
      n.textContent?.includes('Preparando el mapa'),
    );
    expect(msg).toBeDefined();
  });

  it('no pinta nada si no es visible', () => {
    state.set('ready');
    const { el } = render();
    expect(el.children.length).toBe(0);
  });
});
