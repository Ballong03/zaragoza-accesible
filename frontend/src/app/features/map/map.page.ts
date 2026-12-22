import { Spinner } from '../../shared/spinner/spinner';
import {
  afterNextRender,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  OnInit,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { closeDialog, openDialog } from '../../core/dialog';
import { SavedPlacesService } from '../../core/places/saved-places.service';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { apiErrorMessage } from '../../core/api/api-error';
import { ReportsApiService } from '../../core/reports/reports-api.service';
import type { PublicReport } from '../../core/reports/reports.models';
import { AuthService } from '../../core/auth/auth.service';
import { RoutingApiService } from '../../core/routing/routing-api.service';
import { LastRouteService } from '../../core/routing/last-route.service';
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
import { MapView, type PointAction } from './map-view/map-view';
import { PlaceAutocomplete } from './place-autocomplete/place-autocomplete';
import { RouteResultPanel } from './route-result/route-result-panel';
import { formatDuration } from './route-result/route-format';
import { IS_CRAWLER } from '../../core/startup/crawler';

const OUTSIDE = 'El origen y el destino deben estar dentro de Zaragoza.';
const GEO_ERROR = 'No se ha podido obtener tu ubicación. Escribe la dirección o márcala en el mapa.';

const MISSING = 'Elige el origen y el destino.';

@Component({
  selector: 'app-map-page',
  imports: [Spinner, FormsModule, PlaceAutocomplete, MapView, RouteResultPanel, ChoiceGroup, AssistantChat, OfficialLayersPanel],
  templateUrl: './map.page.html',
  styleUrl: './map.page.scss',
})
export class MapPage implements OnInit {
  private readonly api = inject(RoutingApiService);
  private readonly crawler = inject(IS_CRAWLER);
  protected readonly auth = inject(AuthService);
  private readonly savedPlaces = inject(SavedPlacesService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly title = viewChild.required<ElementRef<HTMLElement>>('panelTitle');
  private readonly saveDialog = viewChild.required<ElementRef<HTMLDialogElement>>('saveDialog');
  private readonly noticeEl = viewChild<ElementRef<HTMLElement>>('noticeEl');
  /** Punto del mapa que se va a guardar como lugar (diálogo «Guardar lugar»). */
  protected readonly saving = signal<Place | null>(null);
  protected readonly saveName = signal('');
  protected readonly saveTried = signal(false);
  protected readonly saveError = signal<string | null>(null);
  protected readonly saveBusy = signal(false);
  /** Mensaje tras una acción del mapa (p. ej. «Guardado como «Casa».»). */
  protected readonly notice = signal<string | null>(null);
  /** Anuncio para lectores de pantalla cuando la ruta se calcula sola. */
  protected readonly autoAnnouncement = signal('');
  /** Panel en la vista «Tu ruta» (si hay ruta para lo que está en el formulario) o en la búsqueda. */
  protected readonly routeView = signal(false);
  protected readonly formatDuration = formatDuration;
  /** Punto en el que centrar el mapa («Ver en el mapa» de unas escaleras); el contador repite el mismo punto. */
  protected readonly flyTo = signal<{ lon: number; lat: number; n: number } | null>(null);
  protected readonly profileName = computed(
    () => this.profiles().find((p) => p.slug === this.shownResult()?.profile)?.name ?? null,
  );
  /** Con ruta, el mapa solo enseña los avisos y las obras de esa ruta; sin ella, todos. */
  protected readonly mapReports = computed(() => this.shownResult()?.nearbyReports ?? this.activeReports());
  protected readonly mapWorks = computed(() => {
    const r = this.shownResult();
    if (!r) return this.officialWorks();
    const ids = new Set((r.officialWorksOnRoute ?? []).map((w) => w.id));
    return this.officialWorks().filter((w) => ids.has(w.id));
  });
  /** Última combinación origen-destino-perfil que se ha intentado calcular sola (no se repite si falla). */
  private lastAutoKey: string | null = null;
  /** Se pulsó «Calcular ruta» mientras ya se calculaba: el foco irá a la ruta de esa combinación cuando llegue. */
  private focusPendingKey: string | null = null;
  private readonly reportsApi = inject(ReportsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly injector = inject(Injector);
  private readonly panel = viewChild(RouteResultPanel);
  private readonly chatDialog = viewChild.required<ElementRef<HTMLDialogElement>>('chatDialog');
  private readonly chatButton = viewChild.required<ElementRef<HTMLButtonElement>>('chatButton');
  private readonly chat = viewChild.required(AssistantChat);
  /** Ventana del asistente abierta. */
  protected readonly chatOpen = signal(false);
  private readonly chipOrigen = viewChild.required<ElementRef<HTMLButtonElement>>('chipOrigen');
  private readonly chipDestino = viewChild.required<ElementRef<HTMLButtonElement>>('chipDestino');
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

  constructor() {
    // La última ruta vista se recuerda (en memoria) para el filtro «En mi ruta» de Avisos.
    const lastRoute = inject(LastRouteService);
    effect(() => {
      const r = this.shownResult();
      if (r) lastRoute.route.set(r);
    });
    // Aviso que trae la navegación (p. ej. «Tu cuenta se ha borrado»): se muestra y recibe el foco.
    const incoming = (typeof history !== 'undefined' ? (history.state as { notice?: unknown } | null) : null)?.notice;
    if (typeof incoming === 'string') {
      // Se consume: al recargar o volver atrás no debe salir otra vez (se conserva navigationId, del router).
      history.replaceState({ ...(history.state as object), notice: undefined }, '');
      this.notice.set(incoming);
      afterNextRender(() => this.noticeEl()?.nativeElement.focus(), { injector: this.injector });
    }
    // Sin ruta para lo que hay en el formulario no hay vista «Tu ruta»: si luego llega una sola, no salta a ella.
    effect(() => {
      if (!this.shownResult()) untracked(() => this.routeView.set(false));
    });
    // Con origen, destino y perfil, la ruta se calcula sola (sin mover el foco: puede que sigas rellenando).
    effect(() => {
      const from = this.from();
      const to = this.to();
      const key = this.currentKey();
      const busy = this.loading();
      if (!from || !to || !this.profileSlug() || busy) return;
      if (!isInZaragoza(from) || !isInZaragoza(to)) return;
      if (key === untracked(this.resultKey) || key === this.lastAutoKey) return;
      this.lastAutoKey = key;
      untracked(() => void this.calculate({ auto: true }));
    });
  }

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
    await this.setFromMap(mode === 'from' ? this.from : this.to, p);
  }

  /** Lo elegido en el globo de un punto del mapa. */
  async onPointAction(e: PointAction): Promise<void> {
    this.notice.set(null);
    // Usar el globo es cambiar la búsqueda: se vuelve al formulario.
    this.routeView.set(false);
    if (e.action === 'save') {
      await this.openSave(e.point);
      return;
    }
    // El botón pulsado estaba en el globo, que desaparece: el foco va al campo que se ha rellenado.
    const id = e.action === 'from' ? 'origen' : 'destino';
    afterNextRender(() => document.getElementById(id)?.focus(), { injector: this.injector });
    await this.setFromMap(e.action === 'from' ? this.from : this.to, e.point);
  }

  private async setFromMap(target: typeof this.from, p: LonLat): Promise<void> {
    const place: Place = { label: 'Punto en el mapa', ...p };
    target.set(place);
    try {
      const label = await this.api.reverse(p);
      if (label && target() === place) target.set({ ...place, label });
    } catch {
      /* se queda como "Punto en el mapa" */
    }
  }

  private async openSave(p: LonLat): Promise<void> {
    const place: Place = { label: 'Punto en el mapa', ...p };
    this.saving.set(place);
    this.saveName.set('');
    this.saveTried.set(false);
    this.saveError.set(null);
    openDialog(this.saveDialog().nativeElement);
    try {
      const label = await this.api.reverse(p);
      if (label && this.saving() === place) this.saving.set({ ...place, label });
    } catch {
      /* se guarda como "Punto en el mapa" */
    }
  }

  /** Al cancelar, el botón que abrió el diálogo (en el globo) ya no existe: el foco va al título del panel. */
  protected cancelSave(): void {
    this.closeSave();
    this.title().nativeElement.focus();
  }

  protected closeSave(): void {
    this.saving.set(null);
    closeDialog(this.saveDialog().nativeElement);
  }

  protected async confirmSave(): Promise<void> {
    const place = this.saving();
    const name = this.saveName().trim();
    this.saveTried.set(true);
    if (!place || !name || this.saveBusy()) return;
    this.saveBusy.set(true);
    this.saveError.set(null);
    try {
      await this.savedPlaces.create(name, place);
      this.closeSave();
      this.notice.set(`Guardado como «${name}». Ya puedes elegirlo en Origen o Destino.`);
      // El botón que abrió el diálogo estaba en el globo del mapa, que ya no existe: el foco va al aviso.
      afterNextRender(() => this.noticeEl()?.nativeElement.focus(), { injector: this.injector });
    } catch (err) {
      this.saveError.set(apiErrorMessage(err));
    } finally {
      this.saveBusy.set(false);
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

  protected openChat(): void {
    // Modal: el foco queda dentro, Escape cierra y al cerrar vuelve al botón «Pregúntame».
    const dialog = this.chatDialog().nativeElement;
    openDialog(dialog);
    this.chatOpen.set(true);
    // Se empieza escribiendo: el foco va a la caja de la pregunta.
    dialog.querySelector<HTMLTextAreaElement>('#pregunta')?.focus();
  }

  protected closeChat(): void {
    closeDialog(this.chatDialog().nativeElement);
    this.onChatClosed();
  }

  /** Un clic fuera de la ventana (en el velo) la cierra, como en cualquier chat. */
  protected onChatBackdrop(e: MouseEvent): void {
    const d = this.chatDialog().nativeElement;
    if (e.target !== d) return;
    const r = d.getBoundingClientRect();
    const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    if (!inside) this.closeChat();
  }

  /** Al cerrar (botón o Escape) el foco vuelve a «Pregúntame»; «Ver la ruta en el mapa» lo lleva luego a «Tu ruta». */
  protected onChatClosed(): void {
    if (!this.chatOpen()) return;
    this.chatOpen.set(false);
    this.chat().stopDictation();
    this.chatButton().nativeElement.focus();
  }

  /** «Ver la ruta en el mapa» desde el chat: se cierra y se va a «Tu ruta» de ese mensaje. */
  protected viewAssistantRoute(e: AssistantRoute): void {
    this.closeChat();
    this.showAssistantRoute(e);
    this.openRoute();
  }

  /** «Ver en el mapa» de un aseo o una plaza PMR del asistente: se cierra el chat y se marca el sitio. */
  protected showAssistantPlace(p: { lon: number; lat: number; title: string }): void {
    this.closeChat();
    this.focus.set({ lon: p.lon, lat: p.lat });
    // En el móvil el mapa queda arriba, fuera de la vista: se lleva a la vista.
    this.host.nativeElement.querySelector('.za-map-stage__map')?.scrollIntoView?.({ block: 'nearest' });
    this.autoAnnouncement.set('');
    afterNextRender(() => this.autoAnnouncement.set(`Mapa centrado en ${p.title}, marcado con un círculo.`), {
      injector: this.injector,
    });
  }

  /** Respuesta del asistente con la ventana cerrada: su región viva no se oye, se avisa desde la página. */
  protected onAssistantReplied(): void {
    if (this.chatOpen()) return;
    this.autoAnnouncement.set('');
    afterNextRender(() => this.autoAnnouncement.set('El asistente ha respondido. Abre «Pregúntame» para verlo.'), {
      injector: this.injector,
    });
  }

  /** Intercambia origen y destino (la ruta mostrada deja de valer porque cambia la petición). */
  protected swap(): void {
    const from = this.from();
    this.from.set(this.to());
    this.to.set(from);
  }

  /** «← Cambiar búsqueda»: vuelve al formulario (la ruta sigue en el mapa) con el foco en Origen. */
  protected backToSearch(): void {
    this.routeView.set(false);
    afterNextRender(() => document.getElementById('origen')?.focus(), { injector: this.injector });
  }

  /** «Ver tu ruta»: vuelve a la vista de la ruta con el foco en su título. */
  protected openRoute(): void {
    if (!this.shownResult()) return;
    this.pickMode.set(null);
    this.routeView.set(true);
    afterNextRender(() => this.panel()?.focusHeading(), { injector: this.injector });
  }

  protected showOnMap([lon, lat]: [number, number]): void {
    this.flyTo.set({ lon, lat, n: (this.flyTo()?.n ?? 0) + 1 });
    const s = this.shownResult()?.stairs?.find((x) => x.at[0] === lon && x.at[1] === lat);
    // Se vacía antes para que se vuelva a anunciar aunque se pulse dos veces.
    this.autoAnnouncement.set('');
    afterNextRender(
      () => this.autoAnnouncement.set(s ? `Mapa centrado en las escaleras del paso ${s.stepIndex + 1}.` : 'Mapa centrado.'),
      { injector: this.injector },
    );
  }

  /** Al escribir en Origen o Destino, el error «Elige el origen y el destino» ya no aplica. */
  protected clearMissingError(): void {
    if (this.error() === MISSING) this.error.set(null);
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
    this.routeView.set(true);
  }

  protected async calculate(opts: { auto?: boolean } = {}): Promise<void> {
    // Si ya se está calculando (p. ej. solo, al cambiar el perfil), pulsar el botón no lo repite:
    // el foco irá a la ruta en cuanto llegue la de lo que hay ahora en el formulario.
    if (this.loading()) {
      if (!opts.auto) this.focusPendingKey = this.currentKey();
      return;
    }
    this.error.set(null);
    this.notice.set(null);
    this.autoAnnouncement.set('');
    this.result.set(null);
    // El círculo de un sitio que marcó el asistente ya no hace falta con una ruta nueva.
    this.focus.set(null);
    const from = this.from();
    const to = this.to();
    if (!from || !to) {
      this.error.set(MISSING);
      return;
    }
    if (!isInZaragoza(from) || !isInZaragoza(to)) {
      this.error.set(OUTSIDE);
      return;
    }
    // Cualquier intento (a mano o solo) cuenta: si falla, no se repite solo en bucle.
    this.lastAutoKey = requestKey(from, to, this.profileSlug());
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
      const key = requestKey(from, to, profile);
      // Una ruta de algo que ya ha cambiado no se guarda: no debe tapar otra (p. ej. la del asistente).
      if (key === this.currentKey()) {
        this.resultKey.set(key);
        this.result.set(result);
        const wanted = !opts.auto || this.focusPendingKey === key;
        this.focusPendingKey = null;
        if (wanted) {
          this.pickMode.set(null);
          this.routeView.set(true);
          afterNextRender(() => this.panel()?.focusHeading(), { injector: this.injector });
        } else {
          this.autoAnnouncement.set('Ruta calculada.');
        }
      } else if (this.focusPendingKey !== this.currentKey()) {
        // Lo que se pidió con el botón ya no está en el formulario: no se robará el foco más tarde.
        this.focusPendingKey = null;
      }
    } catch (err) {
      this.focusPendingKey = null;
      this.error.set(apiErrorMessage(err));
    } finally {
      this.loading.set(false);
    }
  }
}

function requestKey(from: Place | null, to: Place | null, profile: string): string {
  return JSON.stringify([from?.lon, from?.lat, to?.lon, to?.lat, profile]);
}
