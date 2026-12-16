import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import type { Subscription } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ownLoader } from '../api/loading';
import { IS_CRAWLER } from './crawler';

export type StartupState = 'checking' | 'waiting' | 'ready' | 'down';

export const SHOW_AFTER_MS = 1000;
export const MIN_VISIBLE_MS = 800;
export const FADE_MS = 400;
export const MESSAGE_EVERY_MS = 4000;
export const SKIP_AFTER_MS = 10_000;
export const RETRY_AFTER_MS = 3000;
export const DOWN_AFTER_MS = 90_000;
const PROGRESS_TICK_MS = 250;

export const STARTUP_MESSAGES = [
  'Despertando el servidor…',
  'Preparando el mapa de Zaragoza…',
  'Cargando avisos y obras…',
  'Ya casi está…',
];
const WAKING = 'Despertando el servidor, puede tardar hasta un minuto';
export const DOWN_MESSAGE = 'No se puede conectar con el servidor.';

/**
 * Arranque de la app: comprueba que el servidor (Render gratuito) está despierto.
 * Solo enseña la pantalla de carga si tarda más de 1 s.
 */
@Injectable({ providedIn: 'root' })
export class StartupService {
  private readonly http = inject(HttpClient);
  private readonly crawler = inject(IS_CRAWLER);

  private readonly _state = signal<StartupState>('checking');
  private readonly shown = signal(false);
  private readonly hidden = signal(false);
  private readonly dismissed = signal(false);
  private readonly _leaving = signal(false);
  private readonly messageIndex = signal(0);
  private readonly _progress = signal(0);
  private readonly _canSkip = signal(false);
  private readonly _announcement = signal('');

  readonly state = this._state.asReadonly();
  readonly visible = computed(() => this.shown() && !this.hidden() && !this.dismissed());
  readonly leaving = this._leaving.asReadonly();
  readonly message = computed(() => STARTUP_MESSAGES[this.messageIndex()]!);
  readonly progress = this._progress.asReadonly();
  readonly canSkip = this._canSkip.asReadonly();
  readonly announcement = this._announcement.asReadonly();

  private timers: ReturnType<typeof setTimeout>[] = [];
  private intervals: ReturnType<typeof setInterval>[] = [];
  private probeSub?: Subscription;
  private startedAt = 0;
  private shownAt = 0;

  start(): void {
    // Los buscadores no esperan a que despierte el servidor: ven la app directamente.
    if (this.crawler) {
      this._state.set('ready');
      return;
    }
    this.begin();
    this.later(SHOW_AFTER_MS, () => this.show());
  }

  /** «Ver el mapa mientras tanto»: cierra la pantalla y ya no vuelve en esta visita. */
  skip(): void {
    this.dismissed.set(true);
    this._announcement.set('');
  }

  /** «Reintentar» desde el estado caído. */
  retry(): void {
    // Tras un fallo, la salida se ofrece siempre.
    this._canSkip.set(true);
    this.begin();
    this.show();
  }

  private begin(): void {
    this.clear();
    this._state.set(this.shown() ? 'waiting' : 'checking');
    this.startedAt = Date.now();
    this._progress.set(0);
    this.later(DOWN_AFTER_MS, () => this.fail());
    this.intervals.push(
      setInterval(() => {
        const t = Date.now() - this.startedAt;
        this._progress.set(90 * (1 - Math.exp(-t / 20_000)));
      }, PROGRESS_TICK_MS),
    );
    this.probe();
  }

  private probe(): void {
    this.probeSub?.unsubscribe();
    this.probeSub = this.http
      .get(`${environment.apiUrl}/health`, { context: ownLoader() })
      .subscribe({
        next: () => this.succeed(),
        error: (err: unknown) => {
          if (err instanceof HttpErrorResponse && err.status === 0) this.fail();
          // 5xx (p. ej. la base de datos aún arrancando): se vuelve a probar.
          else this.later(RETRY_AFTER_MS, () => this.probe());
        },
      });
  }

  private show(): void {
    if (this._state() === 'ready') return;
    const first = !this.shown();
    this.shown.set(true);
    this._state.set('waiting');
    this.shownAt = Date.now();
    this.messageIndex.set(0);
    if (!this.dismissed()) this._announcement.set(WAKING);
    this.intervals.push(
      setInterval(
        () => this.messageIndex.update((i) => Math.min(i + 1, STARTUP_MESSAGES.length - 1)),
        MESSAGE_EVERY_MS,
      ),
    );
    if (first) this.later(SKIP_AFTER_MS - SHOW_AFTER_MS, () => this._canSkip.set(true));
  }

  private succeed(): void {
    this.clear();
    this._state.set('ready');
    this._progress.set(100);
    if (!this.shown() || this.dismissed()) return;
    this._announcement.set('Listo');
    const wait = Math.max(0, MIN_VISIBLE_MS - (Date.now() - this.shownAt));
    this.later(wait, () => {
      this._leaving.set(true);
      this.later(FADE_MS, () => this.hidden.set(true));
    });
  }

  private fail(): void {
    this.clear();
    this._state.set('down');
    this.shown.set(true);
    if (!this.dismissed()) this._announcement.set(DOWN_MESSAGE);
  }

  private later(ms: number, fn: () => void): void {
    this.timers.push(setTimeout(fn, ms));
  }

  private clear(): void {
    this.timers.forEach(clearTimeout);
    this.intervals.forEach(clearInterval);
    this.timers = [];
    this.intervals = [];
    this.probeSub?.unsubscribe();
  }
}
