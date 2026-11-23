import { Component, effect, ElementRef, input, OnDestroy, output, viewChild, afterNextRender } from '@angular/core';
import * as L from 'leaflet';
import type { LonLat, Place, RouteResult } from '../../../core/routing/routing.models';

const CENTER: L.LatLngExpression = [41.6561, -0.8773];

/** Único componente que usa Leaflet. Pinta origen, destino y ruta, y avisa de los clics. */
@Component({
  selector: 'app-map-view',
  template: `<div #map class="map" role="region" aria-label="Mapa de la ruta" [class.picking]="pickMode()"></div>`,
  styles: `
    .map { height: 70vh; min-height: 320px; border-radius: 0.5rem; }
    .picking { cursor: crosshair; }
  `,
})
export class MapView implements OnDestroy {
  readonly route = input<RouteResult | null>(null);
  readonly from = input<Place | null>(null);
  readonly to = input<Place | null>(null);
  readonly pickMode = input<'from' | 'to' | null>(null);
  readonly picked = output<LonLat>();

  private readonly container = viewChild.required<ElementRef<HTMLElement>>('map');
  private map?: L.Map;
  private readonly layers = L.layerGroup();

  constructor() {
    afterNextRender(() => {
      this.map = L.map(this.container().nativeElement, { center: CENTER, zoom: 14 });
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      }).addTo(this.map);
      this.layers.addTo(this.map);
      this.map.on('click', (e: L.LeafletMouseEvent) => {
        if (this.pickMode()) this.picked.emit({ lon: e.latlng.lng, lat: e.latlng.lat });
      });
      this.redraw();
    });
    effect(() => {
      this.route();
      this.from();
      this.to();
      this.redraw();
    });
  }

  private redraw(): void {
    if (!this.map) return;
    this.layers.clearLayers();
    const route = this.route();
    const bounds: L.LatLngExpression[] = [];
    if (route?.geometry.length) {
      const line = route.geometry.map(([lon, lat]) => [lat, lon] as L.LatLngTuple);
      L.polyline(line, { color: '#0a58ca', weight: 6, opacity: 0.85 }).addTo(this.layers);
      bounds.push(...line);
    }
    for (const [place, color, name] of [
      [this.from(), '#146c43', 'Origen'],
      [this.to(), '#b02a37', 'Destino'],
    ] as const) {
      if (!place) continue;
      L.circleMarker([place.lat, place.lon], { radius: 9, color: '#fff', weight: 3, fillColor: color, fillOpacity: 1 })
        .bindTooltip(`${name}: ${place.label}`)
        .addTo(this.layers);
      bounds.push([place.lat, place.lon]);
    }
    if (bounds.length > 1) this.map.fitBounds(L.latLngBounds(bounds), { padding: [40, 40] });
    else if (bounds.length === 1) this.map.setView(bounds[0]!, 16);
  }

  ngOnDestroy(): void {
    this.map?.remove();
  }
}
