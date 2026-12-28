import { afterNextRender, Component, computed, effect, ElementRef, input, OnDestroy, output, signal, viewChild } from '@angular/core';
import * as L from 'leaflet';
import { escapeHtml } from '../../../core/html';
import { officialDetails } from '../../../core/official/official-format';
import {
  OFFICIAL_ICON,
  OFFICIAL_NAME,
  PARKING_MIN_ZOOM,
  type OfficialFeature,
  type OfficialSlug,
  type OfficialWork,
} from '../../../core/official/official.models';
import type { PublicReport } from '../../../core/reports/reports.models';
import type { LonLat, Place, RouteResult } from '../../../core/routing/routing.models';

const CENTER: L.LatLngExpression = [41.6561, -0.8773];

/** Origen: punto con halo, como en el formulario. */
const ORIGIN_ICON = L.divIcon({ className: 'za-end-origen', html: '<span></span>', iconSize: [18, 18], iconAnchor: [9, 9] });
/** Destino: chincheta con la punta en el sitio exacto, como en el formulario. */
const DESTINATION_ICON = L.divIcon({
  className: 'za-end-destino',
  html: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 2c-4 0-7 3-7 7 0 5.3 7 13 7 13s7-7.7 7-13c0-4-3-7-7-7z" /><circle cx="12" cy="9" r="2.6" fill="#fff" stroke="none" /></svg>',
  iconSize: [34, 34],
  iconAnchor: [17, 32],
  tooltipAnchor: [0, -26],
});

/** Escaleras en la ruta: triángulo dorado de aviso. */
const STAIRS_ICON = L.divIcon({
  className: 'za-stairs-marker',
  html: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 2.5 22.5 21h-21z" /><path d="M7 18h3v-3h3v-3h3" class="za-stairs-steps" /></svg>',
  iconSize: [30, 30],
  iconAnchor: [15, 22],
});

/** Punto pulsado en el mapa, mientras se elige qué hacer con él. */
const POINT_ICON = L.divIcon({ className: 'za-point-pick', html: '<span></span>', iconSize: [22, 22], iconAnchor: [11, 11] });

export interface PointAction {
  action: 'from' | 'to' | 'save';
  point: LonLat;
}

/** Único componente que usa Leaflet. Pinta origen, destino y ruta, y avisa de los clics. */
@Component({
  selector: 'app-map-view',
  template: `
    <div #map class="map" role="region" aria-label="Mapa de la ruta" [class.picking]="pickMode()"></div>
    @if (pickMode(); as mode) {
      <!-- El aviso para lectores de pantalla ya está en el formulario. -->
      <p class="za-map-hint za-map-hint--pick" aria-hidden="true">Pulsa en el mapa para elegir el {{ mode === 'from' ? 'origen' : 'destino' }}</p>
    } @else if (parkingHidden()) {
      <p class="za-map-hint" role="status">Acércate para ver las plazas de aparcamiento</p>
    }
  `,
  styles: `
:host { display: block; height: 100%; position: relative; }
    .za-map-hint {
      position: absolute; z-index: 600; left: 50%; top: 12px; transform: translateX(-50%); margin: 0;
      background: var(--za-tinta-fondo); color: #fff; border-radius: 999px; padding: 0.4rem 0.9rem; font-size: 0.9rem;
      box-shadow: 0 4px 12px rgba(29, 36, 51, 0.3);
    }
    .map.picking ::ng-deep .leaflet-marker-icon { cursor: crosshair; }
    .za-map-hint--pick { background: var(--za-ebro-fondo); font-weight: 600; }
    /* Origen y destino: las mismas marcas que el formulario (punto con halo y chincheta). */
    /* Botones de zoom de 44 px (objetivo táctil). */
    :host ::ng-deep .leaflet-control-zoom a { width: 44px; height: 44px; line-height: 44px; font-size: 22px; }
    :host ::ng-deep .za-end-origen span {
      display: block; width: 18px; height: 18px; border-radius: 50%; background: #0b5f6e;
      border: 3px solid #fff; box-shadow: 0 0 0 4px rgba(11, 95, 110, 0.3), 0 2px 6px rgba(0, 0, 0, 0.35);
    }
    :host ::ng-deep .za-end-destino svg {
      display: block; width: 34px; height: 34px; fill: #9a3d1e; stroke: #fff; stroke-width: 1.5;
      filter: drop-shadow(0 2px 3px rgba(0, 0, 0, 0.35));
    }
    :host ::ng-deep .za-stairs-marker svg {
      display: block; width: 30px; height: 30px; fill: #f2b632; stroke: #1d2433; stroke-width: 1.6; stroke-linejoin: round;
      filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.4));
    }
    :host ::ng-deep .za-stairs-marker .za-stairs-steps { fill: none; stroke-width: 1.8; }
    :host ::ng-deep .za-point-pick span {
      display: block; width: 22px; height: 22px; border-radius: 50%; border: 3px solid #1d2433;
      background: rgba(242, 182, 50, 0.85); box-shadow: 0 2px 6px rgba(0, 0, 0, 0.35);
    }
    :host ::ng-deep .za-point-menu { display: grid; gap: 8px; padding-top: 0.75rem; }
    :host ::ng-deep .za-point-menu .btn { min-height: 44px; font-weight: 600; }
    /* Puntos oficiales: círculos con icono, distintos de las chinchetas de avisos. */
    :host ::ng-deep .za-official-marker {
      display: flex; align-items: center; justify-content: center; font-size: 14px; line-height: 1;
      border: 2px solid #fff; border-radius: 50%; box-shadow: 0 1px 4px rgba(0, 0, 0, 0.4);
    }
    :host ::ng-deep .za-official-marker--obras { background: #8a4b08; }
    :host ::ng-deep .za-official-marker--aparcamiento-pmr { background: #0b5f6e; }
    :host ::ng-deep .za-official-marker--aseos { background: #1f6b3a; }
    :host ::ng-deep .za-official-popup p { margin: 0 0 0.25rem; }
    .map { height: 100%; min-height: 280px; }
    .picking { cursor: crosshair; }
    /*
     * Chincheta en forma de gota, color ladrillo, con el emoticono del tipo dentro.
     * Leaflet mueve el contenedor (.report-marker) con su propio transform, así que el giro va en .za-pin.
     * Una gota de 34 px girada 45° mide ≈ 48 px de alto: el contenedor es de 48×48 y la punta queda abajo en el centro.
     */
    :host ::ng-deep .report-marker .za-pin {
      box-sizing: border-box; width: 34px; height: 34px; margin: 7px 0 0 7px;
      display: flex; align-items: center; justify-content: center;
      background: #9a3d1e; border: 3px solid #fff; border-radius: 50% 50% 50% 0;
      transform: rotate(-45deg); box-shadow: 0 2px 6px rgba(0, 0, 0, 0.35);
    }
    :host ::ng-deep .report-marker--oficial .za-pin { border-color: #0b5f6e; border-width: 4px; }
    :host ::ng-deep .report-marker .za-pin > span { transform: rotate(45deg); font-size: 16px; line-height: 1; }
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

  /** Centra el mapa en el punto destacado y lo marca con un círculo. */
  private drawFocus(): void {
    this.focusLayer.clearLayers();
    const f = this.focus();
    if (!f || !this.map) return;
    this.map.setView([f.lat, f.lon], 18, { animate: false });
    L.circle([f.lat, f.lon], { radius: 20, color: '#9a3d1e', weight: 3, fillOpacity: 0.1 }).addTo(this.focusLayer);
  }
  /** Centra el mapa en este punto (p. ej. «Ver en el mapa» de unas escaleras); `n` cambia en cada petición. */
  readonly flyTo = input<{ lon: number; lat: number; n: number } | null>(null);
  readonly picked = output<LonLat>();
  /** Capas del Ayuntamiento encendidas (slug → puntos). */
  readonly officialFeatures = input<Record<string, OfficialFeature[]>>({});
  /** Obras del Ayuntamiento: avisos oficiales, siempre visibles. */
  readonly officialWorks = input<OfficialWork[]>([]);
  readonly centerChanged = output<{ lon: number; lat: number; zoom: number }>();
  /** Con sesión, el globo de un punto del mapa ofrece también «Guardar lugar». */
  readonly canSave = input(false);
  /** Lo elegido en el globo que sale al pulsar un punto del mapa. */
  readonly pointAction = output<PointAction>();
  private readonly zoom = signal(14);
  /** Zona visible del mapa: solo se pintan los puntos oficiales que caen dentro (y un margen). */
  private readonly bounds = signal<L.LatLngBounds | null>(null);
  protected readonly parkingHidden = computed(
    () => !!this.officialFeatures()['aparcamiento-pmr']?.length && this.zoom() < PARKING_MIN_ZOOM,
  );
  private readonly officialLayer = L.layerGroup();
  private resizeObserver?: ResizeObserver;

  private readonly container = viewChild.required<ElementRef<HTMLElement>>('map');
  private map?: L.Map;
  private readonly layers = L.layerGroup();
  private readonly reportLayer = L.layerGroup();
  /** Capa propia para el punto de "Ver en el mapa": drawReports() no la borra. */
  private readonly focusLayer = L.layerGroup();
  /** Marcador provisional del punto pulsado (con su globo de opciones). */
  private readonly menuLayer = L.layerGroup();

  constructor() {
    afterNextRender(() => {
      this.map = L.map(this.container().nativeElement, { center: CENTER, zoom: 14, zoomControl: false });
      // Arriba a la derecha: abajo está el botón del asistente. Con nombres en español.
      L.control.zoom({ position: 'topright', zoomInTitle: 'Acercar', zoomOutTitle: 'Alejar' }).addTo(this.map);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      }).addTo(this.map);
      this.reportLayer.addTo(this.map);
      this.focusLayer.addTo(this.map);
      this.officialLayer.addTo(this.map);
      // Leaflet mide su contenedor al crearse; si el layout crece después (pantalla completa, giro del móvil),
      // hay que avisarle o deja una franja gris sin teselas.
      if (typeof ResizeObserver !== 'undefined') {
        // Al cambiar de tamaño (p. ej. al pasar a «Tu ruta» en el móvil) se vuelve a encuadrar la ruta.
        this.resizeObserver = new ResizeObserver(() => {
          this.map?.invalidateSize({ animate: false });
          if (this.route()) this.redraw();
        });
        this.resizeObserver.observe(this.container().nativeElement);
      }
      this.layers.addTo(this.map);
      this.menuLayer.addTo(this.map);
      // Leaflet pone «Close popup» en inglés al botón de cerrar de los globos.
      this.map.on('popupopen', (e: L.PopupEvent) => {
        e.popup.getElement()?.querySelector('.leaflet-popup-close-button')?.setAttribute('aria-label', 'Cerrar');
      });
      this.map.on('moveend', () => {
        if (!this.map) return;
        const c = this.map.getCenter();
        this.zoom.set(this.map.getZoom());
        this.bounds.set(this.map.getBounds());
        this.centerChanged.emit({ lon: c.lng, lat: c.lat, zoom: this.map.getZoom() });
      });
      this.map.on('click', (e: L.LeafletMouseEvent) => {
        if (this.pickMode()) this.picked.emit({ lon: e.latlng.lng, lat: e.latlng.lat });
        else this.openPointMenu(e.latlng);
      });
      this.redraw();
      this.drawReports();
      this.drawFocus();
    });
    // Un punto destacado que llega después (p. ej. un aseo que propone el asistente).
    effect(() => {
      this.focus();
      if (this.map) this.drawFocus();
    });
    effect(() => {
      const p = this.flyTo();
      if (p && this.map) this.map.setView([p.lat, p.lon], 19, { animate: false });
    });
    // Al entrar en el modo «elegir en el mapa» se cierra el globo de opciones que hubiera.
    effect(() => {
      if (this.pickMode()) this.menuLayer.clearLayers();
    });
    effect(() => {
      this.reports();
      this.officialWorks();
      this.drawReports();
    });
    effect(() => {
      this.officialFeatures();
      this.zoom();
      this.bounds();
      this.drawOfficial();
    });
    effect(() => {
      this.route();
      this.from();
      this.to();
      this.redraw();
    });
  }

  /** Globo con «Salir desde aquí», «Ir hasta aquí» y (con sesión) «Guardar lugar» en el punto pulsado. */
  private openPointMenu(at: L.LatLng): void {
    if (!this.map) return;
    this.menuLayer.clearLayers();
    const point: LonLat = { lon: at.lng, lat: at.lat };
    const box = document.createElement('div');
    box.className = 'za-point-menu';
    const marker = L.marker(at, { icon: POINT_ICON, keyboard: false });
    const add = (label: string, action: PointAction['action'], cls: string) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `btn ${cls}`;
      b.textContent = label;
      b.addEventListener('click', () => {
        this.menuLayer.clearLayers();
        this.pointAction.emit({ action, point });
      });
      box.append(b);
    };
    add('Salir desde aquí', 'from', 'btn-primary');
    add('Ir hasta aquí', 'to', 'btn-primary');
    if (this.canSave()) add('Guardar lugar', 'save', 'btn-outline-secondary');
    marker.addTo(this.menuLayer);
    marker.bindPopup(box, { className: 'za-point-popup', autoPanPadding: [40, 40], autoPanPaddingBottomRight: [210, 100], minWidth: 190 }).openPopup();
    marker.on('popupclose', () => this.menuLayer.removeLayer(marker));
  }

  private redraw(): void {
    if (!this.map) return;
    this.layers.clearLayers();
    const route = this.route();
    const bounds: L.LatLngExpression[] = [];
    if (route?.geometry.length) {
      const line = route.geometry.map(([lon, lat]) => [lat, lon] as L.LatLngTuple);
      // Borde blanco debajo para que la ruta destaque sobre cualquier fondo del mapa.
      L.polyline(line, { color: '#fff', weight: 11, opacity: 1 }).addTo(this.layers);
      L.polyline(line, { color: '#0b5f6e', weight: 6, opacity: 1 }).addTo(this.layers);
      bounds.push(...line);
      for (const s of route.stairs ?? []) {
        L.marker([s.at[1], s.at[0]], { icon: STAIRS_ICON, keyboard: false })
          .bindTooltip(`Escaleras (≈ ${s.distanceM} m)`)
          .addTo(this.layers);
      }
    }
    for (const [place, icon, name] of [
      [this.from(), ORIGIN_ICON, 'Origen'],
      [this.to(), DESTINATION_ICON, 'Destino'],
    ] as const) {
      if (!place) continue;
      L.marker([place.lat, place.lon], { icon, keyboard: false })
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
        // Abajo a la derecha está el botón «Pregúntame».
        paddingBottomRight: wide ? [210, 100] : [40, 80],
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
        html: `<div class="za-pin"><span aria-hidden="true">${escapeHtml(r.type.icon)}</span></div>`,
        iconSize: [48, 48],
        iconAnchor: [24, 48],
      });
      L.marker([r.lat, r.lon], { icon, keyboard: false })
        .bindTooltip(`${escapeHtml(r.type.name)}: ${escapeHtml(r.description)}`)
        .addTo(this.reportLayer);
    }
    // Avisos oficiales del Ayuntamiento: la misma chincheta con borde azul y su tramo de calle.
    for (const w of this.officialWorks()) {
      if (w.line) {
        L.polyline(
          w.line.coordinates.map(([lon, lat]) => [lat, lon] as L.LatLngTuple),
          { color: '#9a3d1e', weight: 4, dashArray: '6 6', interactive: false },
        ).addTo(this.reportLayer);
      }
      const icon = L.divIcon({
        className: 'report-marker report-marker--oficial',
        html: `<div class="za-pin"><span aria-hidden="true">${escapeHtml(w.type.icon)}</span></div>`,
        iconSize: [48, 48],
        iconAnchor: [24, 48],
      });
      const name = `Ayuntamiento · ${w.title}`;
      L.marker([w.lat, w.lon], { icon, keyboard: true, title: name, alt: name })
        .bindTooltip(escapeHtml(name))
        .bindPopup(() => this.officialWorkPopup(w), { className: 'za-official-popup', autoPanPaddingBottomRight: [210, 100] })
        .addTo(this.reportLayer);
    }
  }

  private drawOfficial(): void {
    if (!this.map) return;
    this.officialLayer.clearLayers();
    // Con un margen para que al desplazar un poco no aparezcan de golpe. Fuera de la vista no se crean:
    // así no hay cientos de marcadores invisibles en el orden de tabulación.
    const visible = (this.bounds() ?? this.map.getBounds()).pad(0.25);
    for (const [slug, features] of Object.entries(this.officialFeatures()) as [OfficialSlug, OfficialFeature[]][]) {
      // Más de mil plazas: solo se pintan de cerca.
      if (slug === 'aparcamiento-pmr' && this.zoom() < PARKING_MIN_ZOOM) continue;
      for (const f of features) {
        if (!visible.contains([f.lat, f.lon])) continue;
        if (f.line) {
          L.polyline(
            f.line.coordinates.map(([lon, lat]) => [lat, lon] as L.LatLngTuple),
            { color: '#8a4b08', weight: 4, dashArray: '6 6', interactive: false },
          ).addTo(this.officialLayer);
        }
        const icon = L.divIcon({
          className: `za-official-marker za-official-marker--${slug}`,
          html: `<span aria-hidden="true">${OFFICIAL_ICON[slug]}</span>`,
          iconSize: [26, 26],
          iconAnchor: [13, 13],
        });
        const name = `${OFFICIAL_NAME[slug]}: ${f.title}`;
        L.marker([f.lat, f.lon], { icon, keyboard: true, title: name, alt: name })
          .bindPopup(() => this.officialPopup(slug, f), { className: 'za-official-popup', autoPanPaddingBottomRight: [210, 100] })
          .addTo(this.officialLayer);
      }
    }
  }

  /** Ficha de una obra del Ayuntamiento (aviso oficial). */
  private officialWorkPopup(w: OfficialWork): string {
    const f = { id: 0, lon: w.lon, lat: w.lat, title: w.title, address: w.address, properties: w.properties, line: w.line };
    const parts = [`<p><strong>${escapeHtml(w.title)}</strong></p>`];
    if (w.address && w.address !== w.title) parts.push(`<p>${escapeHtml(w.address)}</p>`);
    for (const line of officialDetails('obras', f)) parts.push(`<p>${escapeHtml(line)}</p>`);
    parts.push('<p><small>Aviso oficial · Fuente: Ayuntamiento de Zaragoza</small></p>');
    return parts.join('');
  }

  /** Ficha de un punto oficial. Todo el texto pasa por escapeHtml (viene del Ayuntamiento). */
  private officialPopup(slug: OfficialSlug, f: OfficialFeature): string {
    const parts = [`<p><strong>${escapeHtml(f.title)}</strong></p>`];
    if (f.address && f.address !== f.title) parts.push(`<p>${escapeHtml(f.address)}</p>`);
    for (const line of officialDetails(slug, f)) parts.push(`<p>${escapeHtml(line)}</p>`);
    parts.push('<p><small>Fuente: Ayuntamiento de Zaragoza</small></p>');
    return parts.join('');
  }

  ngOnDestroy(): void {
    this.resizeObserver?.disconnect();
    const map = this.map;
    this.map = undefined; // los efectos pendientes ya no tocan un mapa destruido
    map?.stop();
    map?.off();
    map?.remove();
  }
}

