import { Injectable, signal } from '@angular/core';
import type { RouteResult } from './routing.models';

/** Última ruta que se ha visto en el mapa (solo en memoria): la usa el filtro «En mi ruta» de Avisos. */
@Injectable({ providedIn: 'root' })
export class LastRouteService {
  readonly route = signal<RouteResult | null>(null);
}
