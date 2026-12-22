import { Spinner } from '../../shared/spinner/spinner';
import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { apiErrorMessage } from '../../core/api/api-error';
import { ReportsApiService } from '../../core/reports/reports-api.service';
import type { PublicReport } from '../../core/reports/reports.models';
import { AuthService } from '../../core/auth/auth.service';
import { RoutingApiService } from '../../core/routing/routing-api.service';
import {
  isInZaragoza,
  type LonLat,
  type MobilityOverrides,
  type Place,
  type PublicProfile,
  type RouteResult,
} from '../../core/routing/routing.models';
import { ChoiceGroup, type ChoiceOption } from '../../shared/choice-group/choice-group';
import { AssistantChat, type AssistantRoute } from './assistant-chat/assistant-chat';
import { OfficialLayersPanel } from './official-layers/official-layers';
import type { OfficialFeature, OfficialWork } from '../../core/official/official.models';
import { OfficialWorksService } from '../../core/official/official-works.service';
import { MapView } from './map-view/map-view';
import { PlaceAutocomplete } from './place-autocomplete/place-autocomplete';
import { RouteResultPanel } from './route-result/route-result-panel';
import { IS_CRAWLER } from '../../core/startup/crawler';

const OUTSIDE = 'El origen y el destino deben estar dentro de Zaragoza.';
const GEO_ERROR = 'No se ha podido obtener tu ubicación. Escribe la dirección o márcala en el mapa.';

@Component({
  selector: 'app-map-page',
  imports: [Spinner, FormsModule, PlaceAutocomplete, MapView, RouteResultPanel, ChoiceGroup, AssistantChat, OfficialLayersPanel],
  templateUrl: './map.page.html',
  styleUrl: './map.page.scss',
})
export class MapPage implements OnInit {
  private readonly api = inject(RoutingApiService);
  private readonly crawler = inject(IS_CRAWLER);
  private readonly auth = inject(AuthService);
  private readonly reportsApi = inject(ReportsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly injector = inject(Injector);
  private readonly panel = viewChild(RouteResultPanel);
  private readonly tabBuscar = viewChild.required<ElementRef<HTMLButtonElement>>('tabBuscar');
  private readonly tabPreguntar = viewChild.required<ElementRef<HTMLButtonElement>>('tabPreguntar');
  private readonly chipOrigen = viewChild.required<ElementRef<HTMLButtonElement>>('chipOrigen');
  private readonly chipDestino = viewChild.required<ElementRef<HTMLButtonElement>>('chipDestino');
  /** Pestaña del panel: buscador clásico o asistente (§7.2). */
  protected readonly mode = signal<'buscar' | 'preguntar'>('buscar');
  /** Capas del Ayuntamiento encendidas, con sus puntos (§8.3). */
  protected readonly official = signal<Record<string, OfficialFeature[]>>({});
  protected readonly mapCenter = signal<{ lon: number; lat: number } | null>(null);
  /** Obras del Ayuntamiento: avisos oficiales siempre visibles. */
  protected readonly officialWorks = signal<OfficialWork[]>([]);
  private readonly officialWorksApi = inject(OfficialWorksService);

  readonly from = signal<Place | null>(null);
  readonly to = signal<Place | null>(null);
  protected readonly profiles = signal<PublicProfile[]>([]);
  protected readonly profileSlug = signal('');
  protected readonly profileOptions = computed<ChoiceOption[]>(() =>
    this.profiles().map((p) => ({ value: p.slug, label: p.name, icon: p.icon })),
  );
  protected readonly pickMode = signal<'from' | 'to' | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly geoMessage = signal<string | null>(null);
  protected readonly result = signal<RouteResult | null>(null);
  protected readonly activeReports = signal<PublicReport[]>([]);
  protected readonly reportsError = signal(false);
  /** Punto en el que centrar el mapa (enlace "Ver en el mapa" del Back-Office: /?lon=…&lat=…). */
  protected readonly focus = signal<LonLat | null>(null);
  /** Perfil y ajustes guardados por el usuario (si tiene sesión). */
  private saved: { profile: string | null; overrides: MobilityOverrides } = { profile: null, overrides: {} };

  /** Origen, destino y perfil con los que se calculó `result`. */
  private readonly resultKey = signal<string | null>(null);
  private readonly currentKey = computed(() => requestKey(this.from(), this.to(), this.profileSlug()));
  /**
   * La ruta solo se muestra mientras origen, destino y perfil sean los mismos con que se calculó.
   * Es un computed (no un effect) para que no dependa del orden en que Angular ejecuta los efectos.
   */
  protected readonly shownResult = computed(() =>
    this.result() && this.resultKey() === this.currentKey() ? this.result() : null,
  );

  async ngOnInit(): Promise<void> {
    const q = this.route.snapshot.queryParamMap;
    const p = { lon: Number(q.get('lon')), lat: Number(q.get('lat')) };
    if (q.has('lon') && q.has('lat') && Number.isFinite(p.lon) && Number.isFinite(p.lat) && isInZaragoza(p)) {
      this.focus.set(p);
    }
    // Las obras oficiales tampoco bloquean: si fallan, el mapa sigue con los avisos de vecinos.
    this.officialWorksApi
      .works()
      .then((w) => this.officialWorks.set(w))
      .catch(() => undefined);
    // Los avisos no bloquean el mapa: si fallan, se avisa y se sigue.
    this.reportsApi
      .active()
      .then((r) => this.activeReports.set(r))
      .catch(() => this.reportsError.set(true));
    try {
      const profiles = await this.api.profiles();
      this.profiles.set(profiles);
      this.profileSlug.set(profiles[0]?.slug ?? '');
      await this.auth.ready();
      if (this.auth.user()) {
        this.saved = await this.api.getMobility();
        if (this.saved.profile && profiles.some((p) => p.slug === this.saved.profile)) {
          this.profileSlug.set(this.saved.profile);
        }
      }
    } catch (err) {
      // A un buscador no se le enseña el error de carga inicial: ve el formulario sin él.
      if (!this.crawler) this.error.set(apiErrorMessage(err));
    }
  }

  protected pickOnMap(mode: 'from' | 'to'): void {
    this.pickMode.set(this.pickMode() === mode ? null : mode);
  }

  /** «Cancelar» desaparece al pulsarlo: el foco vuelve a la ficha que activó el modo. */
  protected cancelPick(): void {
    const mode = this.pickMode();
    this.pickMode.set(null);
    (mode === 'from' ? this.chipOrigen() : this.chipDestino()).nativeElement.focus();
  }

  async onPicked(p: LonLat): Promise<void> {
    const mode = this.pickMode();
    if (!mode) return;
    this.pickMode.set(null);
    const target = mode === 'from' ? this.from : this.to;
    const place: Place = { label: 'Punto en el mapa', ...p };
    target.set(place);
    try {
      const label = await this.api.reverse(p);
      if (label && target() === place) target.set({ ...place, label });
    } catch {
      /* se queda como "Punto en el mapa" */
    }
  }

  protected useMyLocation(): void {
    this.geoMessage.set(null);
    if (!navigator.geolocation) {
      this.geoMessage.set(GEO_ERROR);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const p = { lon: coords.longitude, lat: coords.latitude };
        if (!isInZaragoza(p)) {
          this.geoMessage.set(`Tu ubicación está fuera de Zaragoza. ${OUTSIDE}`);
          return;
        }
        this.from.set({ label: 'Mi ubicación', ...p });
      },
      () => this.geoMessage.set(GEO_ERROR),
      { timeout: 10_000, maximumAge: 60_000 },
    );
  }

  /** Patrón ARIA de pestañas: las flechas cambian de pestaña y mueven el foco. */
  protected onTabKey(e: KeyboardEvent): void {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft' && e.key !== 'Home' && e.key !== 'End') return;
    e.preventDefault();
    const next =
      e.key === 'Home' ? 'buscar' : e.key === 'End' ? 'preguntar' : this.mode() === 'buscar' ? 'preguntar' : 'buscar';
    this.mode.set(next);
    (next === 'buscar' ? this.tabBuscar() : this.tabPreguntar()).nativeElement.focus();
  }

  /** Intercambia origen y destino (la ruta mostrada deja de valer porque cambia la petición). */
  protected swap(): void {
    const from = this.from();
    this.from.set(this.to());
    this.to.set(from);
  }

  /** Una ruta del asistente se pinta en el mapa y deja el buscador con el mismo origen, destino y perfil. */
  showAssistantRoute(e: AssistantRoute): void {
    this.error.set(null);
    this.pickMode.set(null);
    this.from.set(e.from);
    this.to.set(e.to);
    if (this.profiles().some((p) => p.slug === e.profile)) this.profileSlug.set(e.profile);
    this.result.set(e.route);
    this.resultKey.set(requestKey(e.from, e.to, this.profileSlug()));
  }

  protected async calculate(): Promise<void> {
    this.error.set(null);
    this.result.set(null);
    const from = this.from();
    const to = this.to();
    if (!from || !to) {
      this.error.set('Elige el origen y el destino.');
      return;
    }
    if (!isInZaragoza(from) || !isInZaragoza(to)) {
      this.error.set(OUTSIDE);
      return;
    }
    if (this.loading()) return;
    this.loading.set(true);
    try {
      const profile = this.profileSlug();
      const result = await this.api.route({
        from: { lon: from.lon, lat: from.lat },
        to: { lon: to.lon, lat: to.lat },
        profile,
        ...(profile === this.saved.profile && Object.keys(this.saved.overrides).length
          ? { overrides: this.saved.overrides }
          : {}),
      });
      this.resultKey.set(requestKey(from, to, profile));
      this.result.set(result);
      afterNextRender(() => this.panel()?.focusHeading(), { injector: this.injector });
    } catch (err) {
      this.error.set(apiErrorMessage(err));
    } finally {
      this.loading.set(false);
    }
  }
}

function requestKey(from: Place | null, to: Place | null, profile: string): string {
  return JSON.stringify([from?.lon, from?.lat, to?.lon, to?.lat, profile]);
}
