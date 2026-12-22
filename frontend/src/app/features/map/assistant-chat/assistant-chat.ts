import { Spinner } from '../../../shared/spinner/spinner';
import { Component, ElementRef, inject, input, OnDestroy, output, signal } from '@angular/core';
import { AssistantApiService } from '../../../core/assistant/assistant-api.service';
import type { ChatTurn, NearbyPlace } from '../../../core/assistant/assistant.models';
import { formatDistance } from '../route-result/route-format';
import { apiErrorMessage } from '../../../core/api/api-error';
import { worksOnRouteMessage } from '../../../core/official/official.models';
import type { LonLat, Place, RouteResult } from '../../../core/routing/routing.models';
import { canSpeak, speak, speechRecognitionCtor, stopSpeaking, type SpeechRecognitionLike } from '../../../core/speech';

export interface AssistantRoute {
  from: Place;
  to: Place;
  profile: string;
  route: RouteResult;
}

interface Message {
  role: 'user' | 'assistant';
  text: string;
  /** Solo en respuestas con ruta. */
  route?: {
    title: string;
    explanation: string | null;
    steps: string[];
    /** Avisos de la ruta calculados sin IA: se muestran siempre, diga lo que diga la explicación. */
    fallback: boolean;
    /** Aviso destacado si la ruta tiene que pasar por obras del Ayuntamiento. */
    works: string | null;
    warnings: string[];
    nearby: string[];
    /** La ruta en sí, para enseñar en el mapa justo esta con «Ver la ruta en el mapa». */
    data: AssistantRoute;
  };
  /** Solo en respuestas con aseos o plazas PMR cercanas. */
  places?: { intro: string; items: NearbyPlace[] };
}

/** Un lugar en una frase, para el lector de pantalla y «Escuchar». */
function placeText(p: NearbyPlace): string {
  return [`${p.title}, a ${formatDistance(p.distanceM)}`, p.address, p.details].filter(Boolean).join('. ') + '.';
}

const NO_EXPLANATION = 'No he podido redactar la explicación; estos son los pasos';
const FALLBACK = 'Ruta alternativa: no hay una ruta que cumpla todo tu perfil.';
const GEO_ERROR = 'No se ha podido obtener tu ubicación. Escribe desde dónde sales.';
const DICTATION_FAILED = 'No se ha podido dictar. Escribe tu pregunta.';
/** Códigos de error de SpeechRecognition → qué ha pasado y qué hacer. */
const DICTATION_ERRORS: Record<string, string> = {
  'not-allowed': 'El navegador no deja usar el micrófono para dictar. Revisa el permiso o escribe tu pregunta.',
  'service-not-allowed':
    'El navegador no deja usar el micrófono para dictar. Revisa el permiso o escribe tu pregunta.',
  'no-speech': 'No te he oído. Pulsa «Dictar» y habla, o escribe tu pregunta.',
  'audio-capture': 'No se encuentra el micrófono. Escribe tu pregunta.',
  network: 'El dictado necesita conexión a internet. Inténtalo de nuevo o escribe tu pregunta.',
  'language-not-supported': 'Este navegador no puede dictar en español. Escribe tu pregunta.',
};

/** Ventana «Pregúntame» (§7.2): conversación con el asistente de rutas, con dictado y lectura en voz alta. */
@Component({
  selector: 'app-assistant-chat',
  imports: [Spinner],
  templateUrl: './assistant-chat.html',
  styleUrl: './assistant-chat.scss',
})
export class AssistantChat implements OnDestroy {
  private readonly api = inject(AssistantApiService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly profileSlug = input<string>('');
  readonly routeReady = output<AssistantRoute>();
  /** «Ver la ruta en el mapa» de un mensaje con ruta: la de ese mensaje. */
  readonly viewRoute = output<AssistantRoute>();
  /** Ha llegado una respuesta (para avisar si la ventana está cerrada). */
  readonly replied = output<void>();
  /** «Ver en el mapa» de un aseo o una plaza PMR. */
  readonly showPlace = output<{ lon: number; lat: number; title: string }>();
  protected readonly intro =
    'Hola, soy el asistente de Zaragoza a Paso. Dime a dónde quieres ir y cómo te mueves, y te busco una ruta sin obstáculos. También te digo dónde hay aseos públicos o plazas PMR cerca.';
  protected readonly formatDistance = formatDistance;
  /** Preguntas de ejemplo para empezar (fijas: no dependen de la IA). */
  protected readonly suggestions = [
    'Del Pilar a la Aljafería con el carrito',
    'A la estación Delicias en silla de ruedas',
    'Al Parque Grande sin escaleras',
    '¿Hay aseos públicos cerca del Mercado Central?',
  ];

  protected readonly messages = signal<Message[]>([]);
  protected readonly draft = signal('');
  protected readonly sending = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly listening = signal(false);
  protected readonly here = signal<LonLat | null>(null);
  protected readonly geoStatus = signal<string | null>(null);
  /** Qué ha pasado con el dictado, si no ha ido bien. */
  protected readonly voiceStatus = signal<string | null>(null);
  /**
   * Lo que se anuncia al lector de pantalla. Cada respuesta crea un nodo nuevo (id distinto),
   * así una respuesta igual a la anterior también se anuncia.
   */
  protected readonly announcement = signal<{ id: number; text: string } | null>(null);
  private announced = 0;

  protected readonly canDictate = speechRecognitionCtor() !== null;
  protected readonly canSpeak = canSpeak();
  private recognition: SpeechRecognitionLike | null = null;

  protected onInput(e: Event): void {
    this.draft.set((e.target as HTMLTextAreaElement).value);
  }

  /** Una pregunta de ejemplo: se envía tal cual. */
  protected ask(text: string): void {
    this.draft.set(text);
    // Los ejemplos desaparecen al enviar: el foco pasa a la caja de la pregunta para no perderse.
    this.host.nativeElement.querySelector<HTMLTextAreaElement>('#pregunta')?.focus();
    void this.send();
  }

  /** Enter envía; Mayús + Enter salta de línea. */
  protected onKeydown(e: KeyboardEvent): void {
    // keyCode 229: Safari confirma así la escritura con IME (sin isComposing).
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) {
      e.preventDefault();
      void this.send();
    }
  }

  protected async send(): Promise<void> {
    const message = this.draft().trim();
    if (!message || this.sending()) return;
    this.sending.set(true);
    this.error.set(null);
    const history: ChatTurn[] = this.messages().map((m) => ({ role: m.role, text: m.text }));
    try {
      const reply = await this.api.ask({
        message,
        history,
        ...(this.here() ? { here: this.here()! } : {}),
        ...(this.profileSlug() ? { profileSlug: this.profileSlug() } : {}),
      });
      const user: Message = { role: 'user', text: message };
      if (reply.kind === 'places') {
        const intro = reply.places.length
          ? `Estos son los ${reply.layerName} más cercanos a ${reply.near.label}:`
          : `No hay ${reply.layerName} a menos de 2\u00a0km de ${reply.near.label}, según los datos del Ayuntamiento.`;
        const spoken = [intro, ...reply.places.map((p) => placeText(p))].join(' ');
        this.messages.update((m) => [
          ...m,
          user,
          { role: 'assistant', text: spoken, places: { intro, items: reply.places } },
        ]);
        this.announce(spoken);
        this.replied.emit();
      } else if (reply.kind === 'question') {
        this.messages.update((m) => [...m, user, { role: 'assistant', text: reply.text }]);
        this.announce(reply.text);
        this.replied.emit();
      } else {
        const title = `De ${reply.from.label} a ${reply.to.label}`;
        const r = reply.route;
        const info = {
          title,
          explanation: reply.explanation,
          steps: r.steps.map((s) => s.instruction),
          fallback: r.status === 'fallback',
          works: r.officialWorksOnRoute?.length ? worksOnRouteMessage(r.officialWorksOnRoute) : null,
          warnings: r.warnings.map((w) => w.message),
          nearby: r.nearbyReports.map((n) => `${n.type.name}: ${n.description}`),
          data: { from: reply.from, to: reply.to, profile: reply.profile, route: reply.route },
        };
        this.messages.update((m) => [
          ...m,
          user,
          {
            role: 'assistant',
            text: reply.explanation ?? title,
            route: info,
          },
        ]);
        this.announce(this.spokenText(info));
        this.routeReady.emit(info.data);
        this.replied.emit();
      }
      this.draft.set('');
    } catch (err) {
      // El texto escrito se conserva para poder reintentar.
      this.error.set(apiErrorMessage(err));
    } finally {
      this.sending.set(false);
    }
  }

  /** Al cerrar la ventana: deja de escuchar (si no, enviaría con la ventana cerrada). */
  stopDictation(): void {
    const r = this.recognition;
    if (!r) return;
    // Lo oído se queda escrito en la caja, pero no se envía.
    r.onend = () => {
      this.listening.set(false);
      this.recognition = null;
    };
    if (r.abort) r.abort();
    else r.stop();
  }

  protected toggleDictation(): void {
    if (this.listening()) {
      this.recognition?.stop();
      return;
    }
    const Ctor = speechRecognitionCtor();
    if (!Ctor) return;
    this.voiceStatus.set(null);
    const r = new Ctor();
    r.lang = 'es-ES';
    // Resultados parciales: el texto aparece mientras se habla. En iPhone (WebKit, también Chrome)
    // sin ellos no llega ningún texto.
    r.interimResults = true;
    let heard = '';
    let failure: string | null = null;
    r.onresult = (e) => {
      heard = Array.from(e.results)
        .map((res) => res[0]?.transcript ?? '')
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (heard) this.draft.set(heard);
    };
    r.onerror = (e) => {
      failure = e?.error ?? 'desconocido';
    };
    r.onend = () => {
      this.listening.set(false);
      this.recognition = null;
      if (failure && failure !== 'aborted') {
        this.voiceStatus.set(DICTATION_ERRORS[failure] ?? DICTATION_FAILED);
      } else if (heard) {
        // Se habla para no tener que tocar nada: al terminar, la pregunta se envía sola.
        void this.send();
      } else if (!failure) {
        this.voiceStatus.set(DICTATION_ERRORS['no-speech']!);
      }
    };
    this.recognition = r;
    this.listening.set(true);
    try {
      r.start();
    } catch {
      this.listening.set(false);
      this.voiceStatus.set(DICTATION_FAILED);
    }
  }

  protected useMyLocation(): void {
    this.geoStatus.set(null);
    if (!navigator.geolocation) {
      this.geoStatus.set(GEO_ERROR);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        this.here.set({ lon: coords.longitude, lat: coords.latitude });
        this.geoStatus.set('Usaré tu ubicación como punto de salida o para buscar cerca de ti.');
      },
      () => this.geoStatus.set(GEO_ERROR),
      { timeout: 10_000, maximumAge: 60_000 },
    );
  }

  protected listen(text: string): void {
    speak(text);
  }

  protected stop(): void {
    stopSpeaking();
  }

  protected readonly noExplanation = NO_EXPLANATION;
  protected readonly fallbackText = FALLBACK;

  /** Texto completo de una respuesta con ruta: para el lector de pantalla y para «Escuchar». */
  protected spokenText(r: NonNullable<Message['route']>): string {
    const parts = [r.title + '.'];
    if (r.works) parts.push(r.works);
    if (r.fallback) parts.push(FALLBACK);
    parts.push(...r.warnings);
    if (r.nearby.length) parts.push(`Avisos cerca de tu ruta: ${r.nearby.join('; ')}.`);
    parts.push(r.explanation ?? `${NO_EXPLANATION}: ${r.steps.join('. ')}.`);
    return parts.join(' ');
  }

  private announce(text: string): void {
    this.announcement.set({ id: ++this.announced, text });
  }

  ngOnDestroy(): void {
    this.recognition?.stop();
    stopSpeaking();
  }
}
