import { Spinner } from '../../../shared/spinner/spinner';
import { ChoiceGroup, type ChoiceOption } from '../../../shared/choice-group/choice-group';
import { afterNextRender, Component, computed, ElementRef, inject, Injector, OnInit, signal, viewChild } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { apiErrorMessage } from '../../../core/api/api-error';
import { ReportsApiService } from '../../../core/reports/reports-api.service';
import type { PublicReportType } from '../../../core/reports/reports.models';
import { RoutingApiService } from '../../../core/routing/routing-api.service';
import { isInZaragoza, type LonLat, type Place } from '../../../core/routing/routing.models';
import { MapView } from '../../map/map-view/map-view';
import { PlaceAutocomplete } from '../../map/place-autocomplete/place-autocomplete';

const PHOTO_ERROR = 'La foto debe ser JPG, PNG o WEBP de hasta 5 MB.';
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_PHOTO = 5 * 1024 * 1024;

@Component({
  selector: 'app-new-report-page',
  imports: [Spinner, PlaceAutocomplete, MapView, RouterLink, ChoiceGroup],
  templateUrl: './new-report.page.html',
})
export class NewReportPage implements OnInit {
  private readonly api = inject(ReportsApiService);
  private readonly routing = inject(RoutingApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly photoInput = viewChild<ElementRef<HTMLInputElement>>('photoInput');

  protected readonly types = signal<PublicReportType[]>([]);
  protected readonly typeSlug = signal('');
  protected readonly typeOptions = computed<ChoiceOption[]>(() =>
    this.types().map((t) => ({ value: t.slug, label: t.name, icon: t.icon })),
  );
  readonly place = signal<Place | null>(null);
  protected readonly description = signal('');
  protected readonly photo = signal<File | null>(null);
  protected readonly picking = signal(false);
  protected readonly submitted = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly sent = signal(false);
  protected readonly geoMessage = signal<string | null>(null);

  protected readonly descriptionLength = computed(() => this.description().trim().length);
  protected readonly placeError = computed(() => {
    const p = this.place();
    if (!p) return 'Elige el lugar del problema.';
    return isInZaragoza(p) ? null : 'El aviso debe estar dentro de Zaragoza.';
  });
  protected readonly descriptionError = computed(() => {
    const n = this.descriptionLength();
    if (n < 10) return 'Describe el problema con al menos 10 caracteres.';
    return n > 500 ? 'La descripción no puede superar 500 caracteres.' : null;
  });
  protected readonly photoError = computed(() => {
    const f = this.photo();
    return f && (!PHOTO_TYPES.includes(f.type) || f.size > MAX_PHOTO) ? PHOTO_ERROR : null;
  });

  async ngOnInit(): Promise<void> {
    try {
      const types = await this.api.types();
      this.types.set(types);
      this.typeSlug.set(types[0]?.slug ?? '');
      this.prefillFromQuery(types);
    } catch (err) {
      this.error.set(apiErrorMessage(err));
    }
  }

  protected onDescription(e: Event): void {
    this.description.set((e.target as HTMLTextAreaElement).value);
  }

  protected onPhoto(e: Event): void {
    this.photo.set((e.target as HTMLInputElement).files?.[0] ?? null);
  }

  protected useMyLocation(): void {
    this.geoMessage.set(null);
    if (!navigator.geolocation) {
      this.geoMessage.set('No se ha podido obtener tu ubicación. Escribe la dirección o márcala en el mapa.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => this.place.set({ label: 'Mi ubicación', lon: coords.longitude, lat: coords.latitude }),
      () => this.geoMessage.set('No se ha podido obtener tu ubicación. Escribe la dirección o márcala en el mapa.'),
      { timeout: 10_000, maximumAge: 60_000 },
    );
  }

  /**
   * Formulario prellenado desde una obra oficial del mapa (enlace solo para administradores):
   * /avisar?lon=…&lat=…&tipo=obras&descripcion=…
   */
  private prefillFromQuery(types: PublicReportType[]): void {
    const q = this.route.snapshot.queryParamMap;
    const tipo = q.get('tipo');
    if (tipo && types.some((t) => t.slug === tipo)) this.typeSlug.set(tipo);
    const descripcion = q.get('descripcion');
    if (descripcion) this.description.set(descripcion.slice(0, 500));
    const p = { lon: Number(q.get('lon')), lat: Number(q.get('lat')) };
    if (q.has('lon') && q.has('lat') && Number.isFinite(p.lon) && Number.isFinite(p.lat) && isInZaragoza(p)) {
      void this.onPicked(p);
    }
  }

  protected async onPicked(p: LonLat): Promise<void> {
    this.picking.set(false);
    const place: Place = { label: 'Punto en el mapa', ...p };
    this.place.set(place);
    try {
      const label = await this.routing.reverse(p);
      if (label && this.place() === place) this.place.set({ ...place, label });
    } catch {
      /* se queda como "Punto en el mapa" */
    }
  }

  protected async submit(): Promise<void> {
    this.submitted.set(true);
    this.error.set(null);
    this.sent.set(false);
    if (this.placeError() || this.descriptionError() || this.photoError()) {
      // Lleva al primer campo con error para que el lector de pantalla lo lea (con su mensaje).
      const id = this.placeError() ? 'lugar' : this.descriptionError() ? 'descripcion' : 'foto';
      afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(`#${id}`)?.focus(), {
        injector: this.injector,
      });
      return;
    }
    if (this.saving()) return;
    const place = this.place()!;
    const fd = new FormData();
    fd.set('type', this.typeSlug());
    fd.set('lon', String(place.lon));
    fd.set('lat', String(place.lat));
    fd.set('description', this.description().trim());
    const photo = this.photo();
    if (photo) fd.set('photo', photo, photo.name);
    this.saving.set(true);
    try {
      await this.api.create(fd);
      this.sent.set(true);
      this.submitted.set(false);
      this.place.set(null);
      this.description.set('');
      this.photo.set(null);
      const input = this.photoInput()?.nativeElement;
      if (input) input.value = '';
    } catch (err) {
      this.error.set(apiErrorMessage(err));
    } finally {
      this.saving.set(false);
    }
  }
}
