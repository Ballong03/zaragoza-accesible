import { AdminApiService } from '../../../core/admin/admin-api.service';
import { OfficialLayersService } from '../../../core/official/official-layers.service';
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

describe('DashboardPage · Datos del Ayuntamiento', () => {
  const layer = (slug: string, name: string, count: number, lastError: string | null = null) => ({
    slug,
    name,
    count,
    syncedAt: '2026-11-25T05:23:00Z',
    sourceUpdatedAt: null,
    sourceUrl: 'https://www.zaragoza.es/x',
    lastError,
  });
  function setup(layers: unknown[], syncOfficial: () => Promise<unknown> = vi.fn(async () => ({ results: [] }))) {
    const official = { layers: vi.fn(async () => layers), features: vi.fn() };
    const admin = {
      stats: vi.fn(async () => ({ users: 1, blockedUsers: 0, reports: { pendiente: 0, aceptado: 0, resuelto: 0, revisar: 0 } })),
      syncOfficial,
    };
    TestBed.configureTestingModule({
      imports: [DashboardPage],
      providers: [
        provideRouter([]),
        { provide: AdminApiService, useValue: admin },
        { provide: OfficialLayersService, useValue: official },
      ],
    });
    return { official, admin };
  }
  async function render() {
    const f = TestBed.createComponent(DashboardPage);
    for (let i = 0; i < 3; i++) {
      f.detectChanges();
      await f.whenStable();
      await new Promise((r) => setTimeout(r));
    }
    f.detectChanges();
    return { f, el: f.nativeElement as HTMLElement };
  }

  it('muestra una tarjeta «Datos del Ayuntamiento» con número, fecha de copia y último error de cada capa', async () => {
    setup([layer('obras', 'Obras y cortes', 72), layer('aparcamiento-pmr', 'Aparcamiento PMR', 1236), layer('aseos', 'Aseos públicos', 49, 'La fuente no respondió (HTTP 500).')]);
    const { el } = await render();
    const card = el.querySelector<HTMLElement>('[data-testid="datos-ayuntamiento"]')!;
    expect(card.querySelector('h2')?.textContent).toContain('Datos del Ayuntamiento');
    const rows = [...card.querySelectorAll('li')].map((li) => li.textContent!.replace(/\s+/g, ' ').trim());
    expect(rows[0]).toContain('Obras y cortes (avisos oficiales): 72');
    expect(rows[0]).toContain('copiados el 25/11/2026');
    expect(rows[1]).toContain('Aparcamiento PMR: 1236');
    expect(rows[2]).toContain('Último error: La fuente no respondió (HTTP 500).');
  });

  it('«Actualizar ahora» llama a syncOfficial, refresca las capas y anuncia el resultado en role=status', async () => {
    const { official, admin } = setup([layer('obras', 'Obras y cortes', 72)], vi.fn(async () => ({
      results: [
        { slug: 'obras', ok: true, count: 73, discarded: 0 },
        { slug: 'aseos', ok: false, count: 0, discarded: 0, error: 'caída' },
      ],
    })));
    const { f, el } = await render();
    official.layers.mockResolvedValueOnce([layer('obras', 'Obras y cortes', 73)]);
    [...el.querySelectorAll('button')].find((b) => b.textContent!.trim() === 'Actualizar ahora')!.click();
    for (let i = 0; i < 3; i++) {
      f.detectChanges();
      await f.whenStable();
      await new Promise((r) => setTimeout(r));
    }
    f.detectChanges();
    expect(admin.syncOfficial).toHaveBeenCalled();
    expect(official.layers).toHaveBeenCalledTimes(2);
    expect(el.querySelector('[data-testid="datos-ayuntamiento"] [role="status"]')?.textContent).toContain(
      'Actualizado: 1 de 2 capas. Fallaron: aseos.',
    );
    expect(el.textContent).toContain('Obras y cortes (avisos oficiales): 73');
  });

  it('si la actualización falla del todo, el error se muestra en la tarjeta', async () => {
    setup([layer('obras', 'Obras y cortes', 72)], vi.fn(async () => {
      throw new Error('red');
    }));
    const { f, el } = await render();
    [...el.querySelectorAll('button')].find((b) => b.textContent!.trim() === 'Actualizar ahora')!.click();
    for (let i = 0; i < 3; i++) {
      f.detectChanges();
      await f.whenStable();
      await new Promise((r) => setTimeout(r));
    }
    f.detectChanges();
    expect(el.querySelector('[data-testid="datos-ayuntamiento"] [role="alert"]')).not.toBeNull();
  });
});
