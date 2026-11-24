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
    TestBed.inject(HttpTestingController).expectOne(`${environment.apiUrl}/admin/stats`).flush({ users: 7 });
    await f.whenStable();
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    expect(el.querySelector('h1')?.textContent).toContain('Panel de administración');
    expect(el.textContent).toContain('Usuarios registrados');
    expect(el.querySelector('[data-testid="stat-users"]')?.textContent?.trim()).toBe('7');
  });
});
