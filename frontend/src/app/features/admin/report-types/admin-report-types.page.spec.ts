import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AdminApiService } from '../../../core/admin/admin-api.service';
import type { AdminReportType } from '../../../core/admin/admin.models';
import { AdminReportTypesPage } from './admin-report-types.page';

const obras: AdminReportType = {
  id: 1,
  slug: 'obras',
  name: 'Obras',
  icon: '🚧',
  blocksPath: true,
  radiusM: 25,
  active: true,
  sortOrder: 1,
  reportsCount: 4,
};
const otro: AdminReportType = {
  id: 7,
  slug: 'otro',
  name: '<b>raro</b>',
  icon: 'ℹ️',
  blocksPath: false,
  radiusM: 0,
  active: false,
  sortOrder: 7,
  reportsCount: 0,
};

function setup(over: Record<string, unknown> = {}) {
  const api = {
    reportTypes: vi.fn(async () => [obras, otro]),
    createType: vi.fn(async (b: object) => ({ ...obras, id: 9, ...b })),
    updateType: vi.fn(async (id: number, p: object) => ({ ...obras, id, ...p })),
    deleteType: vi.fn(async () => undefined),
    ...over,
  };
  TestBed.configureTestingModule({
    imports: [AdminReportTypesPage],
    providers: [provideRouter([]), { provide: AdminApiService, useValue: api }],
  });
  return api;
}
async function render() {
  const f = TestBed.createComponent(AdminReportTypesPage);
  document.body.appendChild(f.nativeElement);
  const settle = async () => {
    for (let i = 0; i < 3; i++) {
      f.detectChanges();
      await f.whenStable();
      await new Promise((r) => setTimeout(r));
    }
    f.detectChanges();
  };
  await settle();
  const el = f.nativeElement as HTMLElement;
  const row = (t: string) =>
    [...el.querySelectorAll('tbody tr')].find((r) => r.textContent!.includes(t))!;
  const btnIn = (root: Element, t: string) =>
    [...root.querySelectorAll('button')].find((b) => b.textContent!.trim() === t)!;
  const set = (sel: string, v: string | boolean) => {
    const i = el.querySelector<HTMLInputElement>(sel)!;
    if (typeof v === 'boolean') {
      i.checked = v;
      i.dispatchEvent(new Event('change'));
    } else {
      i.value = v;
      i.dispatchEvent(new Event('input'));
    }
    f.detectChanges();
  };
  return { f, el, row, btnIn, set, settle };
}

describe('AdminReportTypesPage', () => {
  it('lista los tipos con estado y número de avisos; Borrar deshabilitado si tiene avisos', async () => {
    setup();
    const { el, row, btnIn } = await render();
    // La navegación la pinta AdminShell, no cada página.
    expect(el.querySelector('nav[aria-label="Administración"]')).toBeNull();
    expect(el.querySelector('h1')?.textContent).toContain('Tipos de aviso');
    expect(row('Obras').textContent).toContain('Sí');
    expect(row('Obras').textContent).toContain('25 m');
    expect(row('Obras').textContent).toContain('Activo');
    expect(btnIn(row('Obras'), 'Borrar').disabled).toBe(true);
    expect(row('Obras').textContent).toContain('Tiene avisos');
    expect(btnIn(row('raro'), 'Borrar').disabled).toBe(false);
    expect(row('raro').textContent).toContain('Inactivo');
  });

  it('Nuevo tipo abre el diálogo y crea con los valores', async () => {
    const api = setup();
    const { el, btnIn, set, settle } = await render();
    btnIn(el, 'Nuevo tipo').click();
    await settle();
    expect(el.querySelector('dialog')!.hasAttribute('open')).toBe(true);
    set('#tipo-nombre', 'Árbol caído');
    set('#tipo-icono', '🌳');
    set('#tipo-desvia', true);
    set('#tipo-radio', '15');
    btnIn(el.querySelector('dialog')!, 'Guardar').click();
    await settle();
    expect(api.createType).toHaveBeenCalledWith({
      name: 'Árbol caído',
      icon: '🌳',
      blocksPath: true,
      radiusM: 15,
      active: true,
    });
    expect(el.querySelector('[role="status"]')?.textContent).toContain('Tipo guardado.');
    expect(el.querySelector('dialog')!.hasAttribute('open')).toBe(false);
  });

  it('desmarcar "¿Desvía las rutas?" deshabilita el radio y envía radiusM 0', async () => {
    const api = setup();
    const { el, row, btnIn, set, settle } = await render();
    btnIn(row('Obras'), 'Editar').click();
    await settle();
    expect(el.querySelector<HTMLInputElement>('#tipo-nombre')!.value).toBe('Obras');
    set('#tipo-desvia', false);
    expect(el.querySelector<HTMLInputElement>('#tipo-radio')!.disabled).toBe(true);
    btnIn(el.querySelector('dialog')!, 'Guardar').click();
    await settle();
    expect(api.updateType).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ blocksPath: false, radiusM: 0 }),
    );
  });

  it('Desactivar llama a updateType con {active:false}', async () => {
    const api = setup();
    const { row, btnIn, settle } = await render();
    btnIn(row('Obras'), 'Desactivar').click();
    await settle();
    expect(api.updateType).toHaveBeenCalledWith(1, { active: false });
  });

  it('un nombre con HTML se muestra como texto', async () => {
    setup();
    const { row } = await render();
    expect(row('raro').textContent).toContain('<b>raro</b>');
    expect(row('raro').querySelector('b')).toBeNull();
  });

  it('un nombre de 1 carácter muestra error de campo y no guarda', async () => {
    const api = setup();
    const { el, btnIn, set, settle } = await render();
    btnIn(el, 'Nuevo tipo').click();
    await settle();
    set('#tipo-nombre', 'A');
    set('#tipo-icono', '🌳');
    btnIn(el.querySelector('dialog')!, 'Guardar').click();
    await settle();
    expect(el.querySelector('#tipo-nombre')?.getAttribute('aria-invalid')).toBe('true');
    expect(api.createType).not.toHaveBeenCalled();
  });

  it('un error del servidor al guardar se ve dentro del diálogo, que sigue abierto', async () => {
    setup({
      createType: vi.fn(async () => {
        throw new HttpErrorResponse({ status: 400, error: { error: 'Datos no válidos' } });
      }),
    });
    const { el, btnIn, set, settle } = await render();
    btnIn(el, 'Nuevo tipo').click();
    await settle();
    set('#tipo-nombre', 'Árbol caído');
    set('#tipo-icono', '🌳');
    btnIn(el.querySelector('dialog')!, 'Guardar').click();
    await settle();
    const dialog = el.querySelector('dialog')!;
    expect(dialog.hasAttribute('open')).toBe(true);
    expect(dialog.querySelector('[role="alert"]')?.textContent).toContain('Datos no válidos');
  });

  it('un tipo que desvía rutas con radio 0 muestra error y no guarda', async () => {
    const api = setup();
    const { el, btnIn, set, settle } = await render();
    btnIn(el, 'Nuevo tipo').click();
    await settle();
    set('#tipo-nombre', 'Árbol caído');
    set('#tipo-icono', '🌳');
    set('#tipo-desvia', true);
    set('#tipo-radio', '0');
    btnIn(el.querySelector('dialog')!, 'Guardar').click();
    await settle();
    expect(api.createType).not.toHaveBeenCalled();
    expect(el.querySelector('#tipo-radio')?.getAttribute('aria-invalid')).toBe('true');
  });

  it('el estado del tipo es una píldora: Activo en verde e Inactivo en neutro', async () => {
    setup();
    const { el } = await render();
    const pills = [...el.querySelectorAll('tbody .za-pill')].map((p) => [p.textContent!.trim(), p.className]);
    expect(pills.some(([t, c]) => t === 'Activo' && c!.includes('za-pill--verde'))).toBe(true);
    expect(pills.some(([t, c]) => t === 'Inactivo' && c!.includes('za-pill--neutro'))).toBe(true);
  });
});
