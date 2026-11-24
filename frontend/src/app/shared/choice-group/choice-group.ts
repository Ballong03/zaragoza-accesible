import { Component, input, model } from '@angular/core';

export interface ChoiceOption {
  value: string;
  label: string;
  icon?: string;
}

/**
 * Grupo de opciones con aspecto de botones. Por dentro son radios nativos con el mismo `name`,
 * así el teclado (Tab y flechas) y los lectores de pantalla funcionan como en cualquier formulario.
 */
@Component({
  selector: 'app-choice-group',
  template: `
    <fieldset class="za-choice">
      <legend class="za-choice__legend">{{ legend() }}</legend>
      <div class="za-choice__options">
        @for (o of options(); track o.value) {
          <div class="za-choice__option">
            <input type="radio" class="za-choice__input" [id]="name() + '-' + o.value" [name]="name()"
                   [value]="o.value" [checked]="o.value === value()" [disabled]="disabled()" (change)="value.set(o.value)" />
            <label class="za-choice__label" [for]="name() + '-' + o.value">
              @if (o.icon) {
                <span aria-hidden="true">{{ o.icon }}</span>
              }
              {{ o.label }}
            </label>
          </div>
        }
      </div>
    </fieldset>
  `,
  styles: `
    .za-choice { margin: 0; padding: 0; border: 0; min-width: 0; }
    .za-choice__legend { font-size: 1rem; font-weight: 700; margin-bottom: 0.35rem; float: none; }
    .za-choice__options {
      display: flex; flex-wrap: wrap; gap: 4px; padding: 4px;
      background: var(--za-cierzo); border: 1px solid var(--za-borde); border-radius: 12px;
    }
    .za-choice__option { position: relative; flex: 1 1 auto; min-width: 0; }
    /* Radio nativo invisible pero enfocable: el foco se dibuja en su etiqueta. */
    .za-choice__input { position: absolute; inset: 0; opacity: 0; margin: 0; cursor: pointer; }
    .za-choice__label {
      display: flex; align-items: center; justify-content: center; gap: 0.4rem;
      min-height: 44px; height: 100%; padding: 0.4rem 0.75rem; border-radius: 9px;
      text-align: center; overflow-wrap: anywhere; cursor: pointer;
    }
    .za-choice__input:checked + .za-choice__label {
      background: #fff; font-weight: 700;
      outline: 2px solid var(--za-ebro); outline-offset: -2px;
      box-shadow: 0 1px 4px rgba(29, 36, 51, 0.2);
    }
    .za-choice__input:focus-visible + .za-choice__label {
      outline: 3px solid #000; box-shadow: 0 0 0 6px var(--za-focus);
    }
    .za-choice__input:disabled + .za-choice__label { opacity: 0.6; cursor: not-allowed; }
  `,
})
export class ChoiceGroup {
  readonly legend = input.required<string>();
  /** `name` de los radios y prefijo de sus ids (`name-value`). */
  readonly name = input.required<string>();
  readonly options = input.required<ChoiceOption[]>();
  readonly value = model<string>('');
  readonly disabled = input(false);
}
