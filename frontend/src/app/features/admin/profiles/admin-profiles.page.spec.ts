import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AdminApiService } from '../../../core/admin/admin-api.service';
import type { AdminProfile } from '../../../core/admin/admin.models';
import { AdminProfilesPage } from './admin-profiles.page';

const silla: AdminProfile = {
  id: 1,
  slug: 'silla-ruedas',
  name: 'Silla de ruedas',
  icon: '♿',
  description: 'Sin escalones.',
  settings: { orsProfile: 'wheelchair', maxInclinePct: 6, maxKerbM: 0.03 },
  active: true,
  sortOrder: 1,
  usersCount: 2,
};
const vision: AdminProfile = {
  ...silla,
  id: 5,
  slug: 'baja-vision',
  name: 'Ceguera o baja visión',
  icon: '🦯',
  settings: { orsProfile: 'foot-walking' },
  usersCount: 0,
};

function setup(over: Record<string, unknown> = {}) {
  const api = {
    profiles: vi.fn(async () => [silla, vision]),
    createProfile: vi.fn(async (b: object) => ({ ...silla, id: 9, ...b })),
    updateProfile: vi.fn(async (id: number, p: object) => ({ ...silla, id, ...p })),
    deleteProfile: vi.fn(async () => undefined),
    ...over,
  };
  TestBed.configureTestingModule({
    imports: [AdminProfilesPage],
    providers: [provideRouter([]), { provide: AdminApiService, useValue: api }],
  });
  return api;
}
async function render() {
  const f = TestBed.createComponent(AdminProfilesPage);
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
    const i = el.querySelector<HTMLInputElement | HTMLSelectElement>(sel)!;
    if (typeof v === 'boolean') {
      (i as HTMLInputElement).checked = v;
      i.dispatchEvent(new Event('change'));
    } else {
      i.value = v;
      i.dispatchEvent(new Event(i.tagName === 'SELECT' ? 'change' : 'input'));
    }
    f.detectChanges();
  };
  return { el, row, btnIn, set, settle };
}

describe('AdminProfilesPage', () => {
  it('lista perfiles con sus ajustes en cm y %', async () => {
    setup();
    const { el, row } = await render();
    // La navegación la pinta AdminShell, no cada página.
    expect(el.querySelector('nav[aria-label="Administración"]')).toBeNull();
    expect(el.querySelector('h1')?.textContent).toContain('Perfiles de movilidad');
    const r = row('Silla de ruedas').textContent!.replace(/\s+/g, ' ');
    expect(r).toContain('Silla de ruedas');
    expect(r).toContain('6 %');
    expect(r).toContain('3 cm');
    expect(r).toContain('2');
    expect(row('baja visión').textContent).toContain('A pie');
  });

  it('crear un perfil wheelchair convierte 6 cm → 0.06', async () => {
    const api = setup();
    const { el, btnIn, set, settle } = await render();
    btnIn(el, 'Nuevo perfil').click();
    await settle();
    set('#perfil-nombre', 'Patinete eléctrico');
    set('#perfil-icono', '🛴');
    set('#perfil-tipo', 'wheelchair');
    set('#perfil-pendiente', '8');
    set('#perfil-bordillo', '6');
    set('#perfil-cortas', true);
    btnIn(el.querySelector('dialog')!, 'Guardar').click();
    await settle();
    expect(api.createProfile).toHaveBeenCalledWith({
      name: 'Patinete eléctrico',
      icon: '🛴',
      description: '',
      settings: {
        orsProfile: 'wheelchair',
        maxInclinePct: 8,
        maxKerbM: 0.06,
        preference: 'shortest',
      },
      active: true,
    });
    expect(el.querySelector('[role="status"]')?.textContent).toContain('Perfil guardado.');
  });

  it('el ritmo medio admite coma decimal, se envía como speedKmh y fuera de 1–8 km/h da error', async () => {
    const api = setup();
    const { el, btnIn, set, settle } = await render();
    btnIn(el, 'Nuevo perfil').click();
    await settle();
    set('#perfil-nombre', 'Patinete eléctrico');
    set('#perfil-icono', '🛴');
    const ritmo = el.querySelector<HTMLInputElement>('#perfil-ritmo')!;
    ritmo.value = 'abc';
    ritmo.dispatchEvent(new Event('input'));
    // Lo escrito no se pierde aunque no sea un número.
    expect(ritmo.value).toBe('abc');
    ritmo.value = '20';
    ritmo.dispatchEvent(new Event('input'));
    btnIn(el.querySelector('dialog')!, 'Guardar').click();
    await settle();
    expect(api.createProfile).not.toHaveBeenCalled();
    expect(el.querySelector('dialog')!.textContent).toContain('La velocidad debe estar entre 1 y 8 km/h.');
    expect(ritmo.getAttribute('aria-describedby')).toContain('perfil-ritmo-error');
    ritmo.value = '3,5';
    ritmo.dispatchEvent(new Event('input'));
    btnIn(el.querySelector('dialog')!, 'Guardar').click();
    await settle();
    expect((api.createProfile.mock.calls[0]![0] as { settings: { speedKmh: number } }).settings.speedKmh).toBe(3.5);
  });

  it('un perfil "A pie" no envía maxInclinePct ni maxKerbM', async () => {
    const api = setup();
    const { el, btnIn, set, settle } = await render();
    btnIn(el, 'Nuevo perfil').click();
    await settle();
    set('#perfil-nombre', 'Paseo');
    set('#perfil-icono', '🚶');
    set('#perfil-tipo', 'foot-walking');
    expect(el.querySelector('#perfil-bordillo')).toBeNull();
    btnIn(el.querySelector('dialog')!, 'Guardar').click();
    await settle();
    expect(api.createProfile.mock.calls[0]![0]).toMatchObject({
      settings: { orsProfile: 'foot-walking' },
    });
    expect(
      (api.createProfile.mock.calls[0]![0] as { settings: object }).settings,
    ).not.toHaveProperty('maxKerbM');
  });

  it('un 409 (último perfil activo) se muestra en role=alert', async () => {
    setup({
      updateProfile: vi.fn(async () => {
        throw new HttpErrorResponse({
          status: 409,
          error: { error: 'Debe quedar al menos un perfil activo.' },
        });
      }),
    });
    const { el, row, btnIn, set, settle } = await render();
    btnIn(row('Silla de ruedas'), 'Desactivar').click();
    await settle();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain(
      'Debe quedar al menos un perfil activo.',
    );
    // y desde el formulario: el error se ve dentro del diálogo abierto
    btnIn(row('Silla de ruedas'), 'Editar').click();
    await settle();
    set('#perfil-activo', false);
    btnIn(el.querySelector('dialog')!, 'Guardar').click();
    await settle();
    const dialog = el.querySelector('dialog')!;
    expect(dialog.hasAttribute('open')).toBe(true);
    expect(dialog.querySelector('[role="alert"]')?.textContent).toContain(
      'Debe quedar al menos un perfil activo.',
    );
  });
});
