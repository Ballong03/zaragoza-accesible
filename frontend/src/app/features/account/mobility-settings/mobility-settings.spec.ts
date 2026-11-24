import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { RoutingApiService } from '../../../core/routing/routing-api.service';
import type { PublicProfile } from '../../../core/routing/routing.models';
import { MobilitySettingsForm } from './mobility-settings';

const profiles: PublicProfile[] = [
  { slug: 'silla-ruedas', name: 'Silla de ruedas', icon: '♿', description: '', settings: { orsProfile: 'wheelchair', maxInclinePct: 6, maxKerbM: 0.03 } },
  { slug: 'baja-vision', name: 'Ceguera o baja visión', icon: '🦯', description: '', settings: { orsProfile: 'foot-walking' } },
];

function setup(saved = { profile: 'silla-ruedas' as string | null, overrides: { maxKerbM: 0.06 } as Record<string, number> }, save?: () => Promise<unknown>) {
  const api = {
    profiles: vi.fn(async () => profiles),
    getMobility: vi.fn(async () => saved),
    saveMobility: vi.fn(save ?? (async (m: unknown) => m)),
  };
  TestBed.configureTestingModule({ imports: [MobilitySettingsForm], providers: [{ provide: RoutingApiService, useValue: api }] });
  return api;
}
async function render() {
  const f = TestBed.createComponent(MobilitySettingsForm);
  for (let i = 0; i < 3; i++) {
    f.detectChanges();
    await f.whenStable();
    await new Promise((r) => setTimeout(r));
  }
  f.detectChanges();
  const el = f.nativeElement as HTMLElement;
  const set = (sel: string, v: string) => {
    const i = el.querySelector<HTMLInputElement | HTMLSelectElement>(sel)!;
    i.value = v;
    i.dispatchEvent(new Event(i.tagName === 'SELECT' ? 'change' : 'input'));
    f.detectChanges();
  };
  const submit = async () => {
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    f.detectChanges();
    await f.whenStable();
    await new Promise((r) => setTimeout(r));
    f.detectChanges();
  };
  const pick = (slug: string) => {
    el.querySelector<HTMLInputElement>(`#perfil-guardado-${slug}`)!.click();
    f.detectChanges();
  };
  return { f, el, set, pick, submit };
}

describe('MobilitySettingsForm', () => {
  it('carga el perfil guardado y convierte 0.06 m en 6 cm', async () => {
    setup();
    const { el } = await render();
    expect(el.querySelector('h2')?.textContent).toContain('Mi perfil de movilidad');
    expect(el.querySelector<HTMLInputElement>('input[name="perfil-guardado"]:checked')!.value).toBe('silla-ruedas');
    expect(el.querySelector<HTMLInputElement>('#bordillo')!.value).toBe('6');
    expect(el.querySelector<HTMLInputElement>('#pendiente')!.value).toBe('6');
    expect(el.querySelector('label[for="bordillo"]')?.textContent).toContain('Bordillo máximo que puedes superar (cm)');
    expect(el.querySelector('label[for="pendiente"]')?.textContent).toContain('Pendiente máxima (%)');
  });

  it('solo muestra los ajustes para perfiles de silla de ruedas', async () => {
    setup();
    const { el, pick } = await render();
    pick('baja-vision');
    expect(el.querySelector('#bordillo')).toBeNull();
  });

  it('Guardar convierte cm a m, llama a saveMobility y anuncia "Perfil guardado."', async () => {
    const api = setup();
    const { el, set, submit } = await render();
    set('#bordillo', '3');
    set('#pendiente', '4');
    await submit();
    expect(api.saveMobility).toHaveBeenCalledWith({ profile: 'silla-ruedas', overrides: { maxKerbM: 0.03, maxInclinePct: 4 } });
    expect(el.querySelector('[role="status"]')?.textContent).toContain('Perfil guardado.');
  });

  it('un perfil sin ajustes se guarda con overrides vacíos', async () => {
    const api = setup();
    const { pick, submit } = await render();
    pick('baja-vision');
    await submit();
    expect(api.saveMobility).toHaveBeenCalledWith({ profile: 'baja-vision', overrides: {} });
  });

  it('valores fuera de rango muestran el error de campo y no guardan', async () => {
    const api = setup();
    const { el, set, submit } = await render();
    set('#pendiente', '40');
    await submit();
    expect(el.querySelector('#pendiente')?.getAttribute('aria-invalid')).toBe('true');
    expect(el.textContent).toContain('Entre 0 y 15.');
    expect(api.saveMobility).not.toHaveBeenCalled();
  });

  it('sin perfil guardado parte del primero de la lista y con sus valores', async () => {
    setup({ profile: null, overrides: {} });
    const { el } = await render();
    expect(el.querySelector<HTMLInputElement>('input[name="perfil-guardado"]:checked')!.value).toBe('silla-ruedas');
    expect(el.querySelector<HTMLInputElement>('#bordillo')!.value).toBe('3');
  });

  it('un error del servidor se muestra en role=alert', async () => {
    setup(undefined, async () => {
      throw new HttpErrorResponse({ status: 0 });
    });
    const { el, submit } = await render();
    await submit();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('No se puede conectar');
  });
});
