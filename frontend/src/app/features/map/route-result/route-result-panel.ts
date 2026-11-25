import { Component, ElementRef, input, viewChild } from '@angular/core';
import type { RouteResult } from '../../../core/routing/routing.models';
import { worksOnRouteMessage } from '../../../core/official/official.models';
import { formatDistance, formatDuration } from './route-format';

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
    @keyframes za-aparece { from { opacity: 0; } to { opacity: 1; } }
  `,
})
export class RouteResultPanel {
  readonly result = input.required<RouteResult>();
  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');

  protected readonly formatDistance = formatDistance;
  protected readonly formatDuration = formatDuration;
  protected readonly worksMessage = worksOnRouteMessage;

  /** Lleva el foco al título para que el lector de pantalla lea el resultado. */
  focusHeading(): void {
    this.heading().nativeElement.focus();
  }
}
