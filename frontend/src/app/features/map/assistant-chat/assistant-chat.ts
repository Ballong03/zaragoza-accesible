import { Component, inject, input, OnDestroy, output, signal } from '@angular/core';
import { AssistantApiService } from '../../../core/assistant/assistant-api.service';
import type { ChatTurn } from '../../../core/assistant/assistant.models';
import { apiErrorMessage } from '../../../core/api/api-error';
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
    warnings: string[];
    nearby: string[];
  };
}

const NO_EXPLANATION = 'No he podido redactar la explicación; estos son los pasos';
const FALLBACK = 'Ruta alternativa: no hay una ruta que cumpla todo tu perfil.';
const GEO_ERROR = 'No se ha podido obtener tu ubicación. Escribe desde dónde sales.';

/** Pestaña «Pregúntame» (§7.2): conversación con el asistente de rutas, con dictado y lectura en voz alta. */
@Component({
  selector: 'app-assistant-chat',
  templateUrl: './assistant-chat.html',
  styleUrl: './assistant-chat.scss',
})
export class AssistantChat implements OnDestroy {
  private readonly api = inject(AssistantApiService);

  readonly profileSlug = input<string>('');
  readonly routeReady = output<AssistantRoute>();

  protected readonly messages = signal<Message[]>([]);
  protected readonly draft = signal('');
  protected readonly sending = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly listening = signal(false);
  protected readonly here = signal<LonLat | null>(null);
  protected readonly geoStatus = signal<string | null>(null);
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
      if (reply.kind === 'question') {
        this.messages.update((m) => [...m, user, { role: 'assistant', text: reply.text }]);
        this.announce(reply.text);
      } else {
        const title = `De ${reply.from.label} a ${reply.to.label}`;
        const r = reply.route;
        const info = {
          title,
          explanation: reply.explanation,
          steps: r.steps.map((s) => s.instruction),
          fallback: r.status === 'fallback',
          warnings: r.warnings.map((w) => w.message),
          nearby: r.nearbyReports.map((n) => `${n.type.name}: ${n.description}`),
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
        this.routeReady.emit({ from: reply.from, to: reply.to, profile: reply.profile, route: reply.route });
      }
      this.draft.set('');
    } catch (err) {
      // El texto escrito se conserva para poder reintentar.
      this.error.set(apiErrorMessage(err));
    } finally {
      this.sending.set(false);
    }
  }

  protected toggleDictation(): void {
    if (this.listening()) {
      this.recognition?.stop();
      return;
    }
    const Ctor = speechRecognitionCtor();
    if (!Ctor) return;
    const r = new Ctor();
    r.lang = 'es-ES';
    r.interimResults = false;
    r.onresult = (e) => {
      const transcript = Array.from(e.results)
        .map((res) => res[0]?.transcript ?? '')
        .join(' ')
        .trim();
      if (transcript) this.draft.set(transcript);
    };
    r.onend = () => this.listening.set(false);
    r.onerror = () => this.listening.set(false);
    this.recognition = r;
    this.listening.set(true);
    r.start();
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
        this.geoStatus.set('Usaré tu ubicación como punto de salida.');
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
