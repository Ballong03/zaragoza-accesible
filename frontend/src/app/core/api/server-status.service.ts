import { HttpErrorResponse, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { catchError, finalize, tap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { IS_CRAWLER } from '../startup/crawler';

export type ServerStatus = 'ok' | 'waking' | 'down';
export const WAKING_AFTER_MS = 3000;

@Injectable({ providedIn: 'root' })
export class ServerStatusService {
  private readonly crawler = inject(IS_CRAWLER);
  private readonly _status = signal<ServerStatus>('ok');
  readonly status = this._status.asReadonly();
  set(s: ServerStatus): void {
    // A los buscadores no se les enseña el aviso de servidor dormido o caído.
    if (this.crawler && s !== 'ok') return;
    this._status.set(s);
  }
}

/** Avisa si el back (Render gratuito) está dormido o caído. */
export const serverStatusInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith(environment.apiUrl)) return next(req);
  const status = inject(ServerStatusService);
  const timer = setTimeout(() => status.set('waking'), WAKING_AFTER_MS);

  return next(req).pipe(
    tap((e) => {
      if (e instanceof HttpResponse) status.set('ok');
    }),
    catchError((err: unknown) => {
      status.set(err instanceof HttpErrorResponse && err.status === 0 ? 'down' : 'ok');
      return throwError(() => err);
    }),
    finalize(() => clearTimeout(timer)),
  );
};
