import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AdminApiService } from '../../../core/admin/admin-api.service';
import { ReportsApiService } from '../../../core/reports/reports-api.service';
import type { AdminReport } from '../../../core/reports/reports.models';
import { AdminReportsPage } from './admin-reports.page';

const pending: AdminReport = {
  id: 'p1',
  lon: -0.8781,
  lat: 41.6566,
  description: 'Valla de obras en el Coso',
  status: 'pendiente',
  hasPhoto: true,
  expectedEndDate: null,
  createdAt: '2026-11-24T10:00:00Z',
  type: { slug: 'obras', name: 'Obras', icon: '🚧', blocksPath: true },
  author: { id: 'u1', name: 'Ana', email: 'ana@mail.com', rejectedReports: 2 },
  acceptedAt: null,
  resolvedAt: null,
  ai: {
    status: 'hecho',
    analyzedAt: '2026-11-24T10:01:00Z',
    suggestedType: null,
    summary: 'Valla que ocupa la acera del Coso',
    duplicates: [],
    suspicious: { flag: false, reasons: [] },
  },
};
const withAi = (ai: Partial<AdminReport['ai']>): AdminReport => ({ ...pending, ai: { ...pending.ai, ...ai } });

function setup(over: Partial<Record<keyof ReportsApiService, unknown>> = {}) {
  const api = {
    adminList: vi.fn(async (status: string) => (status === 'pendiente' ? [pending] : [])),
    accept: vi.fn(async () => ({ ...pending, status: 'aceptado' })),
    reject: vi.fn(async () => undefined),
    resolve: vi.fn(async () => ({ ...pending, status: 'resuelto' })),
    remove: vi.fn(async () => undefined),
    photoBlobUrl: vi.fn(async () => 'blob:foto'),
    update: vi.fn(async (id: string, patch: object) => ({ ...pending, id, ...patch })),
    ...over,
  };
  const adminApi = {
    reportTypes: vi.fn(async () => [
      {
        id: 1,
        slug: 'obras',
        name: 'Obras',
        icon: '🚧',
        blocksPath: true,
        radiusM: 25,
        active: true,
        sortOrder: 1,
        reportsCount: 1,
      },
      {
        id: 3,
        slug: 'acera-cortada',
        name: 'Acera cortada u obstáculo',
        icon: '⛔',
        blocksPath: true,
        radiusM: 20,
        active: true,
        sortOrder: 3,
        reportsCount: 0,
      },
      {
        id: 7,
        slug: 'otro',
        name: 'Otro problema',
        icon: 'ℹ️',
        blocksPath: false,
        radiusM: 0,
        active: false,
        sortOrder: 7,
        reportsCount: 0,
      },
    ]),
  };
  TestBed.configureTestingModule({
    imports: [AdminReportsPage],
    providers: [
      provideRouter([]),
      { provide: ReportsApiService, useValue: api },
      { provide: AdminApiService, useValue: adminApi },
    ],
  });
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
    const b = [...el.querySelectorAll('button')].find((x) =>
      x.textContent!.trim().startsWith(text),
    )!;
    b.click();
    await settle(f);
  };
  return { f, el, click };
}

describe('AdminReportsPage', () => {
  it('muestra la cola pendiente con autor y avisos rechazados antes', async () => {
    setup();
    const { el } = await render();
    // La navegación la pinta AdminShell, no cada página.
    expect(el.querySelector('nav[aria-label="Administración"]')).toBeNull();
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

  it('en la cola, solo la fila en curso muestra el círculo', async () => {
    setup({ accept: vi.fn(() => new Promise(() => undefined)) });
    const { el, f } = await render();
    [...el.querySelectorAll('button')].find((b) => b.textContent!.trim() === 'Aceptar')!.click();
    for (let i = 0; i < 5; i++) await Promise.resolve();
    f.detectChanges();
    expect(el.querySelectorAll('.za-spin').length).toBe(1);
    expect(el.querySelector('[aria-busy="true"]')?.textContent).toContain('Aceptar');
  });

  it('Rechazar pide confirmación; Cancelar no llama al API; Confirmar sí', async () => {
    const api = setup();
    const { el, click } = await render();
    await click('Rechazar');
    const dialog = el.querySelector('dialog')!;
    expect(dialog.hasAttribute('open')).toBe(true);
    expect(dialog.textContent).toContain(
      '¿Rechazar y borrar este aviso? Esta acción no se puede deshacer.',
    );
    await click('Cancelar');
    expect(api.reject).not.toHaveBeenCalled();
    expect(dialog.hasAttribute('open')).toBe(false);
    await click('Rechazar');
    await click('Sí, rechazar y borrar');
    expect(api.reject).toHaveBeenCalledWith('p1');
    expect(el.querySelector('[role="status"]')?.textContent).toContain(
      'Aviso rechazado y borrado.',
    );
  });

  it('un 409 se muestra en role=alert y recarga la lista', async () => {
    const api = setup({
      accept: vi.fn(async () => {
        throw new HttpErrorResponse({
          status: 409,
          error: { error: 'Este aviso ya no está pendiente.' },
        });
      }),
    });
    const { el, click } = await render();
    await click('Aceptar');
    expect(el.querySelector('[role="alert"]')?.textContent).toContain(
      'Este aviso ya no está pendiente.',
    );
    expect(api.adminList).toHaveBeenCalledTimes(2);
  });

  it('la pestaña Revisar pide status=revisar y marca aria-pressed', async () => {
    const api = setup();
    const { el, click } = await render();
    await click('Revisar');
    expect(api.adminList).toHaveBeenLastCalledWith('revisar', undefined);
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
    expect(document.activeElement?.closest('li')?.textContent).toContain(
      'Ascensor parado en Delicias',
    );
    await click('Aceptar');
    expect(document.activeElement).toBe(el.querySelector('h1'));
  });

  it('el filtro de tipo pide adminList(status, "obras")', async () => {
    const api = setup();
    const { el, f } = await render();
    const sel = el.querySelector<HTMLSelectElement>('#filtro-tipo')!;
    expect([...sel.options].map((o) => o.textContent!.trim())).toEqual([
      'Todos',
      '🚧 Obras',
      '⛔ Acera cortada u obstáculo',
      'ℹ️ Otro problema',
    ]);
    sel.value = 'obras';
    sel.dispatchEvent(new Event('change'));
    await settle(f);
    expect(api.adminList).toHaveBeenLastCalledWith('pendiente', 'obras');
  });

  it('Editar abre el diálogo con los valores actuales y guarda los cambios', async () => {
    const api = setup();
    const { el, f, click } = await render();
    await click('Editar');
    const dialog = el.querySelector<HTMLDialogElement>('dialog#editar-aviso')!;
    expect(dialog.hasAttribute('open')).toBe(true);
    const type = dialog.querySelector<HTMLSelectElement>('#editar-tipo')!;
    expect(type.value).toBe('obras');
    expect([...type.options].map((o) => o.value)).toEqual(['obras', 'acera-cortada']); // solo activos
    const desc = dialog.querySelector<HTMLTextAreaElement>('#editar-descripcion')!;
    expect(desc.value).toBe('Valla de obras en el Coso');
    type.value = 'acera-cortada';
    type.dispatchEvent(new Event('change'));
    desc.value = 'Zanja que corta la acera';
    desc.dispatchEvent(new Event('input'));
    f.detectChanges();
    await click('Guardar cambios');
    // solo los campos que han cambiado
    expect(api.update).toHaveBeenCalledWith('p1', {
      type: 'acera-cortada',
      description: 'Zanja que corta la acera',
    });
    expect(el.querySelector('[role="status"]')?.textContent).toContain('Aviso actualizado.');
  });

  it('Quitar fecha envía expectedEndDate null', async () => {
    const api = setup({
      adminList: vi.fn(async () => [{ ...pending, expectedEndDate: '2030-01-10' }]),
    });
    const { el, click } = await render();
    await click('Editar');
    expect(el.querySelector<HTMLInputElement>('#editar-fecha')!.value).toBe('2030-01-10');
    await click('Quitar fecha');
    expect(el.querySelector<HTMLInputElement>('#editar-fecha')!.value).toBe('');
    await click('Guardar cambios');
    expect(api.update).toHaveBeenCalledWith('p1', { expectedEndDate: null });
  });

  it('un 409 al editar se muestra en role=alert y recarga', async () => {
    const api = setup({
      update: vi.fn(async () => {
        throw new HttpErrorResponse({
          status: 409,
          error: { error: 'Los avisos resueltos no se pueden editar.' },
        });
      }),
    });
    const { el, f, click } = await render();
    await click('Editar');
    const desc = el.querySelector<HTMLTextAreaElement>('#editar-descripcion')!;
    desc.value = 'Texto nuevo que no se debe perder';
    desc.dispatchEvent(new Event('input'));
    f.detectChanges();
    await click('Guardar cambios');
    // el error se ve dentro del diálogo, que sigue abierto con lo escrito
    const dialog = el.querySelector('dialog#editar-aviso')!;
    expect(dialog.hasAttribute('open')).toBe(true);
    expect(dialog.querySelector('[role="alert"]')?.textContent).toContain(
      'Los avisos resueltos no se pueden editar.',
    );
    expect(el.querySelector<HTMLTextAreaElement>('#editar-descripcion')!.value).toBe(
      'Texto nuevo que no se debe perder',
    );
    expect(api.adminList).toHaveBeenCalledTimes(2);
  });

  it('un aviso de un tipo desactivado muestra su tipo como "(inactivo)" y se puede guardar sin cambiarlo', async () => {
    const api = setup({
      adminList: vi.fn(async () => [
        {
          ...pending,
          type: { slug: 'otro', name: 'Otro problema', icon: 'ℹ️', blocksPath: false },
        },
      ]),
    });
    const { el, f, click } = await render();
    await click('Editar');
    const type = el.querySelector<HTMLSelectElement>('#editar-tipo')!;
    expect(type.value).toBe('otro');
    expect(type.selectedOptions[0]!.textContent).toContain('(inactivo)');
    const desc = el.querySelector<HTMLTextAreaElement>('#editar-descripcion')!;
    desc.value = 'Descripción corregida sin cambiar tipo';
    desc.dispatchEvent(new Event('input'));
    f.detectChanges();
    await click('Guardar cambios');
    expect(api.update).toHaveBeenCalledWith('p1', {
      description: 'Descripción corregida sin cambiar tipo',
    });
  });

  it('una descripción de menos de 10 caracteres no se envía y muestra el error', async () => {
    const api = setup();
    const { el, f, click } = await render();
    await click('Editar');
    const desc = el.querySelector<HTMLTextAreaElement>('#editar-descripcion')!;
    desc.value = 'corta';
    desc.dispatchEvent(new Event('input'));
    f.detectChanges();
    await click('Guardar cambios');
    expect(api.update).not.toHaveBeenCalled();
    expect(desc.getAttribute('aria-invalid')).toBe('true');
  });

  describe('Sugerencias de la IA', () => {
    const box = (el: HTMLElement) => el.querySelector<HTMLElement>('section.za-ai')!;

    it('muestra resumen, tipo sugerido y duplicados en «Sugerencias de la IA»', async () => {
      setup({
        adminList: vi.fn(async (st: string) =>
          st === 'pendiente'
            ? [
                withAi({
                  suggestedType: { slug: 'acera-cortada', name: 'Acera cortada', icon: '⛔' },
                  duplicates: [
                    { id: 'd1', typeName: 'Obras', typeIcon: '🚧', description: 'Valla ya avisada', status: 'aceptado', distanceM: 30 },
                  ],
                }),
              ]
            : [],
        ),
      });
      const { el } = await render();
      const b = box(el);
      const title = b.querySelector('h3')!;
      expect(title.textContent).toContain('Sugerencias de la IA');
      expect(b.getAttribute('aria-labelledby')).toBe(title.id);
      expect(b.textContent).toContain('Valla que ocupa la acera del Coso');
      expect(b.textContent).toContain('Tipo sugerido: ⛔ Acera cortada');
      expect(b.textContent).toContain('Valla ya avisada');
      expect(b.textContent).toContain('a 30 m');
      expect(b.textContent).toContain('Aceptado');
    });

    it('no muestra tipo sugerido si es null', async () => {
      setup();
      const { el } = await render();
      expect(box(el).textContent).not.toContain('Tipo sugerido');
    });

    it('sospecha: píldora ladrillo con el texto «Revisar con atención» y la lista de motivos', async () => {
      setup({
        adminList: vi.fn(async (st: string) =>
          st === 'pendiente' ? [withAi({ suspicious: { flag: true, reasons: ['Texto sin sentido', 'Esta persona tiene 3 avisos rechazados'] } })] : [],
        ),
      });
      const { el } = await render();
      const pill = box(el).querySelector('.za-pill--ladrillo')!;
      expect(pill.textContent!.trim()).toBe('Revisar con atención');
      const items = [...box(el).querySelectorAll('li')].map((li) => li.textContent!.trim());
      expect(items).toEqual(['Texto sin sentido', 'Esta persona tiene 3 avisos rechazados']);
    });

    it('status pendiente → «Analizando…»', async () => {
      setup({ adminList: vi.fn(async (st: string) => (st === 'pendiente' ? [withAi({ status: 'pendiente', summary: null })] : [])) });
      const { el } = await render();
      expect(box(el).textContent).toContain('Analizando…');
    });

    it('status error o null → «Sin análisis» y botón «Volver a analizar» que llama a analyze(id) y sustituye el aviso', async () => {
      const api = setup({
        adminList: vi.fn(async (st: string) => (st === 'pendiente' ? [withAi({ status: 'error', summary: null })] : [])),
        analyze: vi.fn(async () => withAi({ status: 'hecho', summary: 'Resumen nuevo' })),
      });
      const { el, click } = await render();
      expect(box(el).textContent).toContain('Sin análisis');
      await click('Volver a analizar');
      expect(api.analyze).toHaveBeenCalledWith('p1');
      expect(box(el).textContent).toContain('Resumen nuevo');
      expect(box(el).textContent).not.toContain('Sin análisis');
    });

    it('error 503 al reanalizar → mensaje en role=alert dentro de la tarjeta', async () => {
      setup({
        adminList: vi.fn(async (st: string) => (st === 'pendiente' ? [withAi({ status: null, summary: null })] : [])),
        analyze: vi.fn(async () => {
          throw new HttpErrorResponse({ status: 503, error: { error: 'La IA no está disponible ahora. Inténtalo más tarde.' } });
        }),
      });
      const { el, click } = await render();
      await click('Volver a analizar');
      expect(box(el).querySelector('[role="alert"]')?.textContent).toContain('La IA no está disponible ahora. Inténtalo más tarde.');
    });

    it('un resumen con HTML se muestra como texto', async () => {
      setup({ adminList: vi.fn(async (st: string) => (st === 'pendiente' ? [withAi({ summary: '<img src=x onerror=alert(1)>' })] : [])) });
      const { el } = await render();
      expect(box(el).querySelector('img')).toBeNull();
      expect(box(el).textContent).toContain('<img src=x onerror=alert(1)>');
    });
  });
});
