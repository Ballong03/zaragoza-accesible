import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ReportsApiService } from '../../../core/reports/reports-api.service';
import type { PublicReport } from '../../../core/reports/reports.models';
import { MyReports } from './my-reports';

const base: PublicReport = {
  id: 'r1', lon: -0.88, lat: 41.65, description: 'Valla de obras en el Coso', status: 'pendiente', hasPhoto: true,
  expectedEndDate: null, createdAt: '2026-11-24T10:00:00Z', type: { slug: 'obras', name: 'Obras', icon: '🚧', blocksPath: true },
};

function setup(reports: PublicReport[]) {
  const api = { mine: vi.fn(async () => reports), photoBlobUrl: vi.fn(async () => 'blob:foto-r1') };
  TestBed.configureTestingModule({ imports: [MyReports], providers: [provideRouter([]), { provide: ReportsApiService, useValue: api }] });
  return api;
}
async function render() {
  const f = TestBed.createComponent(MyReports);
  for (let i = 0; i < 3; i++) {
    f.detectChanges();
    await f.whenStable();
    await new Promise((r) => setTimeout(r));
  }
  f.detectChanges();
  return f.nativeElement as HTMLElement;
}

describe('MyReports', () => {
  it('lista los avisos con su estado en texto', async () => {
    setup([base, { ...base, id: 'r2', status: 'aceptado', hasPhoto: false, description: 'Ascensor parado en la estación' }]);
    const el = await render();
    expect(el.querySelector('h2#mis-avisos')?.textContent).toContain('Mis avisos');
    const items = [...el.querySelectorAll('li')].map((li) => li.textContent!.replace(/\s+/g, ' '));
    expect(items[0]).toContain('Pendiente de revisión');
    expect(items[0]).toContain('Valla de obras en el Coso');
    expect(items[0]).toContain('24/11/2026');
    expect(items[1]).toContain('Aceptado');
  });

  it('cada estado usa su píldora: pendiente neutra, aceptado ebro, resuelto verde', async () => {
    setup([base, { ...base, id: 'r2', status: 'aceptado' }, { ...base, id: 'r3', status: 'resuelto' }]);
    const el = await render();
    const pills = [...el.querySelectorAll('li .za-pill')].map((p) => p.className);
    expect(pills[0]).toContain('za-pill--neutro');
    expect(pills[1]).toContain('za-pill--ebro');
    expect(pills[2]).toContain('za-pill--verde');
  });

  it('mientras carga muestra el esqueleto y no «Cargando…» visible', () => {
    TestBed.configureTestingModule({
      imports: [MyReports],
      providers: [
        provideRouter([]),
        { provide: ReportsApiService, useValue: { mine: vi.fn(() => new Promise(() => undefined)) } },
      ],
    });
    const f = TestBed.createComponent(MyReports);
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    expect(el.querySelector('app-skeleton-list')).not.toBeNull();
    expect(el.querySelector('p.text-body-secondary')).toBeNull();
  });

  it('sin avisos muestra el texto y el enlace a /avisar', async () => {
    setup([]);
    const el = await render();
    expect(el.textContent).toContain('Todavía no has enviado ningún aviso.');
    expect(el.querySelector('a[href="/avisar"]')).not.toBeNull();
  });

  it('las fotos usan photoBlobUrl y tienen alt descriptivo', async () => {
    const api = setup([base]);
    const el = await render();
    expect(api.photoBlobUrl).toHaveBeenCalledWith('r1');
    const img = el.querySelector('img')!;
    expect(img.getAttribute('src')).toBe('blob:foto-r1');
    expect(img.getAttribute('alt')).toBe('Foto del aviso: Obras');
  });
});
