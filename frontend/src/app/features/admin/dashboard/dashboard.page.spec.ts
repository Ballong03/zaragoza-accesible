import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../../environments/environment';
import { DashboardPage } from './dashboard.page';

describe('DashboardPage', () => {
  it('muestra el número de usuarios de /api/admin/stats', async () => {
    TestBed.configureTestingModule({
      imports: [DashboardPage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    const f = TestBed.createComponent(DashboardPage);
    f.detectChanges();
    TestBed.inject(HttpTestingController)
      .expectOne(`${environment.apiUrl}/admin/stats`)
      .flush({ users: 7, blockedUsers: 1, reports: { pendiente: 3, aceptado: 4, resuelto: 5, revisar: 2 } });
    await f.whenStable();
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    expect(el.querySelector('nav[aria-label="Administración"]')).toBeNull();
    expect(el.querySelector('[data-testid="stat-users"]')?.closest('.za-card')).not.toBeNull();
    expect(el.querySelector('h1')?.textContent).toContain('Panel de administración');
    expect(el.textContent).toContain('Usuarios registrados');
    expect(el.querySelector('[data-testid="stat-users"]')?.textContent?.trim()).toBe('7');
    expect(el.querySelector('[data-testid="stat-blockedUsers"]')?.textContent?.trim()).toBe('1');
    expect(el.querySelector('[data-testid="stat-pendiente"]')?.textContent?.trim()).toBe('3');
    expect(el.querySelector('[data-testid="stat-aceptado"]')?.textContent?.trim()).toBe('4');
    expect(el.querySelector('[data-testid="stat-revisar"]')?.textContent?.trim()).toBe('2');
    expect(el.querySelector('[data-testid="stat-resuelto"]')?.textContent?.trim()).toBe('5');
    expect(el.textContent).toContain('Avisos pendientes');
    expect(el.textContent).toContain('Usuarios bloqueados');
  });
});
