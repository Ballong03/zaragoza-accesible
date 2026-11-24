import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ReportsApiService } from '../../../core/reports/reports-api.service';
import type { AdminReport } from '../../../core/reports/reports.models';
import { AdminReportsPage } from './admin-reports.page';

const pending: AdminReport = {
  id: 'p1', lon: -0.8781, lat: 41.6566, description: 'Valla de obras en el Coso', status: 'pendiente', hasPhoto: true,
  expectedEndDate: null, createdAt: '2026-11-24T10:00:00Z', type: { slug: 'obras', name: 'Obras', icon: '🚧', blocksPath: true },
  author: { id: 'u1', name: 'Ana', email: 'ana@mail.com', rejectedReports: 2 }, acceptedAt: null, resolvedAt: null,
};

function setup(over: Partial<Record<keyof ReportsApiService, unknown>> = {}) {
  const api = {
    adminList: vi.fn(async (status: string) => (status === 'pendiente' ? [pending] : [])),
    accept: vi.fn(async () => ({ ...pending, status: 'aceptado' })),
    reject: vi.fn(async () => undefined),
    resolve: vi.fn(async () => ({ ...pending, status: 'resuelto' })),
    remove: vi.fn(async () => undefined),
    photoBlobUrl: vi.fn(async () => 'blob:foto'),
    ...over,
  };
  TestBed.configureTestingModule({ imports: [AdminReportsPage], providers: [provideRouter([]), { provide: ReportsApiService, useValue: api }] });
  return api;
}
async function settle(f: ReturnType<typeof TestBed.createComponent<AdminReportsPage>>) {
  for (let i = 0; i < 3; i++) {
    f.detectChanges();
    await f.whenStable();
    await new Promise((r) => setTimeout(r));
  }
  f.detectChanges();
}
async function render() {
  const f = TestBed.createComponent(AdminReportsPage);
  document.body.appendChild(f.nativeElement);
  await settle(f);
  const el = f.nativeElement as HTMLElement;
  const click = async (text: string) => {
    const b = [...el.querySelectorAll('button')].find((x) => x.textContent!.trim().startsWith(text))!;
    b.click();
    await settle(f);
  };
  return { f, el, click };
}

describe('AdminReportsPage', () => {
  it('muestra la cola pendiente con autor y avisos rechazados antes', async () => {
    setup();
    const { el } = await render();
    expect(el.querySelector('h1')?.textContent).toContain('Avisos');
    expect(el.textContent).toContain('Pendientes (1)');
    expect(el.textContent).toContain('Valla de obras en el Coso');
    expect(el.textContent).toContain('Ana');
    expect(el.textContent).toContain('ana@mail.com');
    expect(el.textContent).toContain('2 avisos rechazados antes');
    expect(el.querySelector('img')?.getAttribute('alt')).toBe('Foto del aviso: Obras');
    expect(el.querySelector('a[href*="lon=-0.8781"]')).not.toBeNull();
  });

  it('Aceptar envía la fecha elegida y anuncia "Aviso aceptado."', async () => {
    const api = setup();
    const { el, f, click } = await render();
    const date = el.querySelector<HTMLInputElement>('input[type="date"]')!;
    date.value = '2026-12-31';
    date.dispatchEvent(new Event('input'));
    f.detectChanges();
    await click('Aceptar');
    expect(api.accept).toHaveBeenCalledWith('p1', '2026-12-31');
    expect(el.querySelector('[role="status"]')?.textContent).toContain('Aviso aceptado.');
    expect(el.textContent).not.toContain('Valla de obras en el Coso');
  });

  it('Rechazar pide confirmación; Cancelar no llama al API; Confirmar sí', async () => {
    const api = setup();
    const { el, click } = await render();
    await click('Rechazar');
    const dialog = el.querySelector('dialog')!;
    expect(dialog.hasAttribute('open')).toBe(true);
    expect(dialog.textContent).toContain('¿Rechazar y borrar este aviso? Esta acción no se puede deshacer.');
    await click('Cancelar');
    expect(api.reject).not.toHaveBeenCalled();
    expect(dialog.hasAttribute('open')).toBe(false);
    await click('Rechazar');
    await click('Sí, rechazar y borrar');
    expect(api.reject).toHaveBeenCalledWith('p1');
    expect(el.querySelector('[role="status"]')?.textContent).toContain('Aviso rechazado y borrado.');
  });

  it('un 409 se muestra en role=alert y recarga la lista', async () => {
    const api = setup({
      accept: vi.fn(async () => {
        throw new HttpErrorResponse({ status: 409, error: { error: 'Este aviso ya no está pendiente.' } });
      }),
    });
    const { el, click } = await render();
    await click('Aceptar');
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Este aviso ya no está pendiente.');
    expect(api.adminList).toHaveBeenCalledTimes(2);
  });

  it('la pestaña Revisar pide status=revisar y marca aria-pressed', async () => {
    const api = setup();
    const { el, click } = await render();
    await click('Revisar');
    expect(api.adminList).toHaveBeenLastCalledWith('revisar');
    const tab = [...el.querySelectorAll('button')].find((b) => b.textContent!.includes('Revisar'))!;
    expect(tab.getAttribute('aria-pressed')).toBe('true');
    expect(el.textContent).toContain('No hay avisos en esta lista.');
  });

  it('tras moderar, el foco pasa al siguiente aviso; si no quedan, al título', async () => {
    const second = { ...pending, id: 'p2', description: 'Ascensor parado en Delicias' };
    let calls = 0;
    setup({ adminList: vi.fn(async () => (calls++ === 0 ? [pending, second] : [])) });
    const { el, click } = await render();
    await click('Aceptar');
    expect(document.activeElement?.tagName).toBe('H2');
    expect(document.activeElement?.closest('li')?.textContent).toContain('Ascensor parado en Delicias');
    await click('Aceptar');
    expect(document.activeElement).toBe(el.querySelector('h1'));
  });
});
