import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { routes } from './app.routes';
import { loadingInterceptor } from './core/api/loading';
import { serverStatusInterceptor } from './core/api/server-status.service';
import { authInterceptor } from './core/auth/auth.interceptor';
import { AuthService } from './core/auth/auth.service';
import { StartupService } from './core/startup/startup.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding()),
    provideHttpClient(withInterceptors([serverStatusInterceptor, loadingInterceptor, authInterceptor])),
    // No se espera: la app se muestra al momento (con el aviso de "despertando el servidor"
    // si hace falta) y solo las rutas protegidas esperan a la sesión.
    provideAppInitializer(() => {
      void inject(AuthService).restoreSession();
    }),
    // Pantalla de arranque solo si el servidor tarda en despertar (no bloquea el arranque).
    provideAppInitializer(() => inject(StartupService).start()),
  ],
};
