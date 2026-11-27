import { HttpContext, HttpContextToken, type HttpInterceptorFn } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { finalize } from 'rxjs';
import { environment } from '../../../environments/environment';

/** Marca las peticiones que ya tienen su propia animación de espera (no cuentan para la barra global). */
export const OWN_LOADER = new HttpContextToken<boolean>(() => false);

export const ownLoader = (): HttpContext => new HttpContext().set(OWN_LOADER, true);

export const LOADING_BAR_AFTER_MS = 400;

/** Barra fina global: se enciende si hay peticiones a la API en curso desde hace más de 400 ms. */
@Injectable({ providedIn: 'root' })
export class LoadingService {
  private readonly _active = signal(false);
  readonly active = this._active.asReadonly();
  private inFlight = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;

  begin(): void {
    if (this.inFlight++ === 0) {
      this.timer = setTimeout(() => this._active.set(true), LOADING_BAR_AFTER_MS);
    }
  }

  end(): void {
    if (this.inFlight === 0) return;
    if (--this.inFlight === 0) {
      clearTimeout(this.timer);
      this._active.set(false);
    }
  }
}

export const loadingInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith(environment.apiUrl) || req.context.get(OWN_LOADER)) return next(req);
  const loading = inject(LoadingService);
  loading.begin();
  return next(req).pipe(finalize(() => loading.end()));
};
