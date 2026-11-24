import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ChoiceGroup, type ChoiceOption } from './choice-group';

@Component({
  imports: [ChoiceGroup],
  template: `<app-choice-group legend="Me desplazo" name="perfil" [options]="options" [(value)]="value" [disabled]="disabled()" />`,
})
class Host {
  options: ChoiceOption[] = [
    { value: 'a', label: 'Silla de ruedas', icon: '♿' },
    { value: 'b', label: 'Andador' },
  ];
  value = signal('a');
  disabled = signal(false);
}

describe('ChoiceGroup', () => {
  async function render() {
    const f = TestBed.createComponent(Host);
    f.detectChanges();
    await f.whenStable();
    return { f, el: f.nativeElement as HTMLElement, host: f.componentInstance };
  }

  it('pinta un radio por opción dentro de un fieldset con su legend', async () => {
    const { el } = await render();
    expect(el.querySelector('fieldset legend')?.textContent?.trim()).toBe('Me desplazo');
    expect(el.querySelectorAll('fieldset input[type="radio"]')).toHaveLength(2);
  });

  it('marca el radio cuyo value coincide con value()', async () => {
    const { el } = await render();
    expect(el.querySelector<HTMLInputElement>('#perfil-a')!.checked).toBe(true);
    expect(el.querySelector<HTMLInputElement>('#perfil-b')!.checked).toBe(false);
  });

  it('al elegir otro radio actualiza value (model)', async () => {
    const { f, el, host } = await render();
    el.querySelector<HTMLInputElement>('#perfil-b')!.click();
    f.detectChanges();
    expect(host.value()).toBe('b');
  });

  it('los radios comparten name, así el navegador gestiona las flechas', async () => {
    const { el } = await render();
    const names = [...el.querySelectorAll<HTMLInputElement>('input[type="radio"]')].map((r) => r.name);
    expect(names).toEqual(['perfil', 'perfil']);
  });

  it('el icono es aria-hidden y la etiqueta accesible es el nombre', async () => {
    const { el } = await render();
    const label = el.querySelector('label[for="perfil-a"]')!;
    expect(label.querySelector('[aria-hidden="true"]')?.textContent).toBe('♿');
    expect(label.textContent!.replace('♿', '').trim()).toBe('Silla de ruedas');
  });

  it('disabled deshabilita todos los radios', async () => {
    const { f, el, host } = await render();
    host.disabled.set(true);
    f.detectChanges();
    expect([...el.querySelectorAll<HTMLInputElement>('input[type="radio"]')].every((r) => r.disabled)).toBe(true);
  });
});
