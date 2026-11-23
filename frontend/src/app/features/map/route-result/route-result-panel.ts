import { Component, ElementRef, input, viewChild } from '@angular/core';
import type { RouteResult } from '../../../core/routing/routing.models';
import { formatDistance, formatDuration } from './route-format';

@Component({
  selector: 'app-route-result-panel',
  templateUrl: './route-result-panel.html',
})
export class RouteResultPanel {
  readonly result = input.required<RouteResult>();
  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');

  protected readonly formatDistance = formatDistance;
  protected readonly formatDuration = formatDuration;

  /** Lleva el foco al título para que el lector de pantalla lea el resultado. */
  focusHeading(): void {
    this.heading().nativeElement.focus();
  }
}
