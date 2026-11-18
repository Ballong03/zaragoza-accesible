import { TestBed } from '@angular/core/testing';
import { ServerStatusService } from '../../core/api/server-status.service';
import { ServerStatusBanner } from './server-status-banner';

describe('ServerStatusBanner', () => {
  it('anuncia en role="status" cuando el servidor está despertando o caído', () => {
    const f = TestBed.createComponent(ServerStatusBanner);
    const s = TestBed.inject(ServerStatusService);
    const el = f.nativeElement as HTMLElement;
    f.detectChanges();
    const region = el.querySelector('[role="status"]')!;
    expect(region.getAttribute('aria-live')).toBe('polite');
    expect(region.textContent?.trim()).toBe('');
    s.set('waking');
    f.detectChanges();
    expect(region.textContent).toContain('Despertando el servidor, puede tardar hasta un minuto…');
    s.set('down');
    f.detectChanges();
    expect(region.textContent).toContain(
      'No se puede conectar con el servidor. Inténtalo de nuevo en unos minutos.',
    );
  });
});
