import { Spinner } from '../../../shared/spinner/spinner';
import { Component, computed, inject, input, OnInit, output, signal } from '@angular/core';
import { officialDetails } from '../../../core/official/official-format';
import { OfficialLayersService } from '../../../core/official/official-layers.service';
import {
  OFFICIAL_ICON,
  type OfficialFeature,
  type OfficialLayer,
  type OfficialSlug,
} from '../../../core/official/official.models';
import { formatDate } from '../../../core/reports/report-format';

const ZARAGOZA_CENTER = { lon: -0.8773, lat: 41.6561 };
const PARKING_LIST_MAX = 50;

/** «Datos del Ayuntamiento» (§8.3): interruptores de las capas oficiales y su alternativa en texto. */
@Component({
  selector: 'app-official-layers',
  imports: [Spinner],
  templateUrl: './official-layers.html',
  styleUrl: './official-layers.scss',
})
export class OfficialLayersPanel implements OnInit {
  private readonly api = inject(OfficialLayersService);

  /** Centro actual del mapa: la lista de aparcamiento muestra las plazas más cercanas. */
  readonly center = input<{ lon: number; lat: number } | null>(null);
  /** Capas encendidas con sus puntos (para pintarlas en el mapa). */
  readonly changed = output<Record<string, OfficialFeature[]>>();

  protected readonly layers = signal<OfficialLayer[]>([]);
  protected readonly on = signal<Partial<Record<OfficialSlug, OfficialFeature[]>>>({});
  protected readonly loading = signal<OfficialSlug | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly icon = OFFICIAL_ICON;
  protected readonly formatDate = formatDate;
  protected readonly details = officialDetails;
  protected readonly parkingMax = PARKING_LIST_MAX;

  /** Capas encendidas, en el orden de la lista, con los puntos que se listan en texto. */
  protected readonly lists = computed(() => {
    const c = this.center() ?? ZARAGOZA_CENTER;
    return this.layers().flatMap((l) => {
      const features = this.on()[l.slug];
      if (!features) return [];
      const shown =
        l.slug === 'aparcamiento-pmr'
          ? [...features].sort((a, b) => dist(a, c) - dist(b, c)).slice(0, PARKING_LIST_MAX)
          : features;
      return [{ layer: l, total: features.length, shown }];
    });
  });

  async ngOnInit(): Promise<void> {
    try {
      // Las obras ya no son una capa que se enciende: son avisos oficiales siempre visibles.
      this.layers.set((await this.api.layers()).filter((l) => l.slug !== 'obras'));
    } catch {
      this.error.set('No se han podido cargar los datos del Ayuntamiento.');
    }
  }

  protected isOn(slug: OfficialSlug): boolean {
    return !!this.on()[slug];
  }

  protected async toggle(l: OfficialLayer, e: Event): Promise<void> {
    const box = e.target as HTMLInputElement;
    // Mientras carga no se deshabilita la casilla (el foco saltaría al principio de la página): se ignora el clic.
    if (this.loading() === l.slug) {
      box.checked = true;
      return;
    }
    this.error.set(null);
    if (!box.checked) {
      this.on.update((o) => Object.fromEntries(Object.entries(o).filter(([s]) => s !== l.slug)));
      this.changed.emit({ ...this.on() } as Record<string, OfficialFeature[]>);
      return;
    }
    this.loading.set(l.slug);
    try {
      const features = await this.api.features(l.slug);
      this.on.update((o) => ({ ...o, [l.slug]: features }));
      this.changed.emit({ ...this.on() } as Record<string, OfficialFeature[]>);
    } catch {
      box.checked = false;
      this.error.set(`No se han podido cargar «${l.name}».`);
    } finally {
      this.loading.set(null);
    }
  }
}

/** Distancia aproximada (grados, corrigiendo la longitud por la latitud de Zaragoza): basta para ordenar. */
function dist(a: { lon: number; lat: number }, b: { lon: number; lat: number }): number {
  const dx = (a.lon - b.lon) * Math.cos((41.65 * Math.PI) / 180);
  const dy = a.lat - b.lat;
  return dx * dx + dy * dy;
}
