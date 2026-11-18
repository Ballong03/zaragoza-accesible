import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';

// Los guards esperan a que termine restoreSession(): así una recarga directa de /cuenta
// no manda a /login mientras el servidor (quizá dormido) responde.

export const authGuard: CanActivateFn = async (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.ready();
  return auth.user() ? true : router.createUrlTree(['/login'], { queryParams: { volver: state.url } });
};

export const adminGuard: CanActivateFn = async (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.ready();
  if (!auth.user()) return router.createUrlTree(['/login'], { queryParams: { volver: state.url } });
  return auth.isAdmin() ? true : router.createUrlTree(['/']);
};
