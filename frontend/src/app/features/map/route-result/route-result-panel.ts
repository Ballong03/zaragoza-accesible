import { Component, computed, ElementRef, input, output, viewChild } from '@angular/core';
import type { RouteResult } from '../../../core/routing/routing.models';
import { worksOnRouteMessage } from '../../../core/official/official.models';
import { formatDistance, formatDuration } from './route-format';
import { TURN_PATHS, turnOf } from './route-turns';

@Component({
  selector: 'app-route-result-panel',
  templateUrl: './route-result-panel.html',
  styles: `
    .za-route {
      margin-top: 1.25rem; padding-top: 1.25rem; border-top: 1px solid var(--za-linea);
      animation: za-aparece 150ms ease-out;
    }
    .za-route-summary { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.25rem 0.75rem; margin-bottom: 0.75rem; }
    .za-route-duration { font-size: 2.125rem; line-height: 1.1; letter-spacing: -0.02em; }
    .za-route-distance { color: var(--za-texto-suave); }
    .za-route-list { list-style: none; padding: 0; margin: 0; }
    .za-route-list > li { padding: 0.6rem 0; border-bottom: 1px solid var(--za-linea); }
    .za-route-list > li:last-child { border-bottom: 0; }
    .za-route-list--steps { counter-reset: paso; }
    .za-route-list--steps > li { counter-increment: paso; display: flex; gap: 0.6rem; }
    .za-route-list--steps > li::before {
      content: counter(paso); flex: none; width: 1.6rem; height: 1.6rem; border-radius: 50%;
      background: var(--za-ebro-claro); color: var(--za-ebro); font-weight: 700; font-size: 0.85rem;
      display: inline-flex; align-items: center; justify-content: center;
    }
    .za-route-back { display: inline-flex; align-items: center; gap: 6px; min-height: 44px; padding: 0 0.25rem;
      margin: -0.5rem 0 0.5rem -0.25rem; font-weight: 600; text-decoration: none; }
    .za-route-back svg { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 2.4;
      stroke-linecap: round; stroke-linejoin: round; }
    .za-route-trip { color: var(--za-texto-suave); margin-bottom: 0.5rem; }
    .za-route-trip strong { color: var(--za-tinta); }
    .za-turn { flex: none; width: 24px; height: 24px; margin-top: 1px; fill: none; stroke: var(--za-ebro);
      stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }
    .za-step-text { flex: 1 1 auto; }
    .za-ojo { list-style: none; padding: 0; margin: 0 0 1rem; }
    .za-ojo > li { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.5rem;
      padding: 0.5rem 0.75rem; border-left: 4px solid var(--za-oro); background: var(--za-aviso-fondo); border-radius: 8px; }
    .za-ojo > li + li { margin-top: 0.5rem; }
    .za-ojo .btn { min-height: 44px; }
    @keyframes za-aparece { from { opacity: 0; } to { opacity: 1; } }
  `,
})
export class RouteResultPanel {
  readonly result = input.required<RouteResult>();
  readonly fromLabel = input<string | null>(null);
  readonly toLabel = input<string | null>(null);
  /** Nombre del perfil («Silla de ruedas»): el tiempo es a su ritmo. */
  readonly profileName = input<string | null>(null);
  /** «← Cambiar búsqueda». */
  readonly back = output<void>();
  /** «Ver en el mapa» de un tramo de escaleras: su punto [lon, lat]. */
  readonly showOnMap = output<[number, number]>();

  /** Pasos (por índice) que tienen escaleras y cuántos metros. */
  protected readonly stairsByStep = computed(() => {
    const m = new Map<number, number>();
    for (const s of this.result().stairs ?? []) m.set(s.stepIndex, (m.get(s.stepIndex) ?? 0) + s.distanceM);
    return m;
  });
  protected readonly turnOf = turnOf;
  protected readonly turnPaths = TURN_PATHS;
  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');

  protected readonly formatDistance = formatDistance;
  protected readonly formatDuration = formatDuration;
  protected readonly worksMessage = worksOnRouteMessage;

  /** Lleva el foco al título para que el lector de pantalla lea el resultado. */
  focusHeading(): void {
    this.heading().nativeElement.focus();
  }
}
