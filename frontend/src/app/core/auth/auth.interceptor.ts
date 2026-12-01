import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';

const isApi = (url: string) => url.startsWith(environment.apiUrl);
// login, register, google y evaluator muestran su propio error; /me lo gestiona restoreSession sin redirigir
// (un visitante con un token caducado debe poder ver la portada pública).
const handlesOwn401 = (url: string) => /\/auth\/(login|register|me|google|evaluator)$/.test(url);

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  if (!isApi(req.url)) return next(req);
  const auth = inject(AuthService);
  const router = inject(Router);
  const token = auth.token();
  const authReq = token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;

  return next(authReq).pipe(
    catchError((err: unknown) => {
      if (err instanceof HttpErrorResponse && err.status === 401 && !handlesOwn401(req.url)) {
        auth.logout();
        void router.navigateByUrl('/login');
      }
      return throwError(() => err);
    }),
  );
};
