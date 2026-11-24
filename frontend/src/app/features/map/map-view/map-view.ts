import { Component, effect, ElementRef, input, OnDestroy, output, viewChild, afterNextRender } from '@angular/core';
import * as L from 'leaflet';
import { escapeHtml } from '../../../core/html';
import type { PublicReport } from '../../../core/reports/reports.models';
import type { LonLat, Place, RouteResult } from '../../../core/routing/routing.models';

const CENTER: L.LatLngExpression = [41.6561, -0.8773];

/** Único componente que usa Leaflet. Pinta origen, destino y ruta, y avisa de los clics. */
@Component({
  selector: 'app-map-view',
  template: `<div #map class="map" role="region" aria-label="Mapa de la ruta" [class.picking]="pickMode()"></div>`,
  styles: `
    :host { display: block; height: 100%; }
    .map { height: 100%; min-height: 280px; }
    .picking { cursor: crosshair; }
    :host ::ng-deep .report-marker {
      display: flex; align-items: center; justify-content: center; font-size: 18px;
      background: #fff; border: 2px solid #212529; border-radius: 50%;
    }
  `,
})
export class MapView implements OnDestroy {
  readonly route = input<RouteResult | null>(null);
  readonly from = input<Place | null>(null);
  readonly to = input<Place | null>(null);
  readonly pickMode = input<'from' | 'to' | null>(null);
  readonly reports = input<PublicReport[]>([]);
  /** Si se indica, el mapa se centra ahí con zoom de calle y lo resalta. */
  readonly focus = input<LonLat | null>(null);
  readonly picked = output<LonLat>();

  private readonly container = viewChild.required<ElementRef<HTMLElement>>('map');
  private map?: L.Map;
  private readonly layers = L.layerGroup();
  private readonly reportLayer = L.layerGroup();
  /** Capa propia para el punto de "Ver en el mapa": drawReports() no la borra. */
  private readonly focusLayer = L.layerGroup();

  constructor() {
    afterNextRender(() => {
      this.map = L.map(this.container().nativeElement, { center: CENTER, zoom: 14, zoomControl: false });
      L.control.zoom({ position: 'bottomright' }).addTo(this.map);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      }).addTo(this.map);
      this.reportLayer.addTo(this.map);
      this.focusLayer.addTo(this.map);
      this.layers.addTo(this.map);
      this.map.on('click', (e: L.LeafletMouseEvent) => {
        if (this.pickMode()) this.picked.emit({ lon: e.latlng.lng, lat: e.latlng.lat });
      });
      this.redraw();
      this.drawReports();
      const f = this.focus();
      if (f) {
        this.map.setView([f.lat, f.lon], 18, { animate: false });
        L.circle([f.lat, f.lon], { radius: 20, color: '#b02a37', weight: 3, fillOpacity: 0.1 }).addTo(this.focusLayer);
      }
    });
    effect(() => {
      this.reports();
      this.drawReports();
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
    // Sin animación: si el componente se destruye a mitad de un zoom animado, Leaflet falla (_leaflet_pos).
    if (bounds.length > 1) {
      // En escritorio el panel flotante tapa la izquierda del mapa: la ruta se encuadra a su derecha.
      const wide = typeof matchMedia === 'function' && matchMedia('(min-width: 992px)').matches;
      this.map.fitBounds(L.latLngBounds(bounds), {
        paddingTopLeft: wide ? [420, 40] : [40, 40],
        paddingBottomRight: [40, 40],
        animate: false,
      });
    }
    else if (bounds.length === 1) this.map.setView(bounds[0]!, 16, { animate: false });
  }

  private drawReports(): void {
    if (!this.map) return;
    this.reportLayer.clearLayers();
    for (const r of this.reports()) {
      const icon = L.divIcon({
        className: 'report-marker',
        html: `<span aria-hidden="true">${escapeHtml(r.type.icon)}</span>`,
        iconSize: [32, 32],
        iconAnchor: [16, 16],
      });
      L.marker([r.lat, r.lon], { icon, keyboard: false })
        .bindTooltip(`${escapeHtml(r.type.name)}: ${escapeHtml(r.description)}`)
        .addTo(this.reportLayer);
    }
  }

  ngOnDestroy(): void {
    const map = this.map;
    this.map = undefined; // los efectos pendientes ya no tocan un mapa destruido
    map?.stop();
    map?.off();
    map?.remove();
  }
}

