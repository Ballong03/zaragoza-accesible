import { InjectionToken } from '@angular/core';
import { environment } from '../../../environments/environment';

/** Parte de Google Identity Services (`google.accounts.id`) que usa la app. */
export interface GoogleAccountsId {
  initialize(config: {
    client_id: string;
    callback: (response: { credential: string }) => void;
    ux_mode?: 'popup';
    cancel_on_tap_outside?: boolean;
  }): void;
  renderButton(
    parent: HTMLElement,
    options: {
      type?: 'standard';
      text?: 'continue_with';
      locale?: string;
      theme?: 'outline';
      size?: 'large';
      shape?: 'rectangular';
      width?: number;
    },
  ): void;
}

declare global {
  interface Window {
    google?: { accounts?: { id?: GoogleAccountsId } };
    /** Solo fuera de producción: las e2e activan el botón con un ID ficticio. */
    __zaGoogleClientId?: string;
  }
}

const SCRIPT_URL = 'https://accounts.google.com/gsi/client';
let loading: Promise<GoogleAccountsId> | undefined;

/** Carga el script de Google una sola vez y resuelve `google.accounts.id`. */
export function loadGoogleIdentity(): Promise<GoogleAccountsId> {
  const ready = window.google?.accounts?.id;
  if (ready) return Promise.resolve(ready);
  loading ??= new Promise<GoogleAccountsId>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT_URL;
    script.async = true;
    script.onload = () => {
      const id = window.google?.accounts?.id;
      if (id) resolve(id);
      else reject(new Error('Google Identity Services no está disponible'));
    };
    script.onerror = () => reject(new Error('No se ha podido cargar Google Identity Services'));
    document.head.appendChild(script);
  }).catch((err: unknown) => {
    loading = undefined; // permite reintentar al volver a la página
    throw err;
  });
  return loading;
}

/** ID de cliente OAuth de Google (público). Vacío: no hay acceso con Google. */
export const GOOGLE_CLIENT_ID = new InjectionToken<string>('GOOGLE_CLIENT_ID', {
  factory: () =>
    (!environment.production && window.__zaGoogleClientId) || environment.googleClientId,
});

export const GOOGLE_IDENTITY_LOADER = new InjectionToken<() => Promise<GoogleAccountsId>>(
  'GOOGLE_IDENTITY_LOADER',
  { factory: () => loadGoogleIdentity },
);
