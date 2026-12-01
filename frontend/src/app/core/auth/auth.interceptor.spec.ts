import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { environment } from '../../../environments/environment';
import { authInterceptor } from './auth.interceptor';
import { AuthService, TOKEN_KEY } from './auth.service';

describe('authInterceptor', () => {
  let http: HttpClient;
  let ctrl: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(TOKEN_KEY, 'tok');
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    ctrl = TestBed.inject(HttpTestingController);
  });

  it('añade Authorization solo en las peticiones a apiUrl', () => {
    http.get(`${environment.apiUrl}/algo`).subscribe();
    http.get('https://tiles.example.com/1.png').subscribe();
    expect(ctrl.expectOne(`${environment.apiUrl}/algo`).request.headers.get('Authorization')).toBe(
      'Bearer tok',
    );
    expect(ctrl.expectOne('https://tiles.example.com/1.png').request.headers.has('Authorization')).toBe(
      false,
    );
  });

  it('ante un 401 cierra la sesión y navega a /login', () => {
    const nav = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const logout = vi.spyOn(TestBed.inject(AuthService), 'logout');
    http.get(`${environment.apiUrl}/algo`).subscribe({ error: () => undefined });
    ctrl.expectOne(`${environment.apiUrl}/algo`).flush({}, { status: 401, statusText: 'x' });
    expect(logout).toHaveBeenCalled();
    expect(nav).toHaveBeenCalledWith('/login');
  });

  it('un 401 del propio login no redirige (lo muestra el formulario)', () => {
    const nav = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    http.post(`${environment.apiUrl}/auth/login`, {}).subscribe({ error: () => undefined });
    ctrl.expectOne(`${environment.apiUrl}/auth/login`).flush({}, { status: 401, statusText: 'x' });
    expect(nav).not.toHaveBeenCalled();
  });

  it('un 401 de Google o del enlace del evaluador no redirige (lo muestra su página)', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    for (const path of ['/auth/google', '/auth/evaluator']) {
      http.post(`${environment.apiUrl}${path}`, {}).subscribe({ error: () => undefined });
      ctrl.expectOne(`${environment.apiUrl}${path}`).flush({}, { status: 401, statusText: 'No' });
    }
    expect(navigate).not.toHaveBeenCalled();
  });

  it('un 401 de /auth/me al arrancar no redirige a /login (la portada es pública)', () => {
    const nav = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    http.get(`${environment.apiUrl}/auth/me`).subscribe({ error: () => undefined });
    ctrl.expectOne(`${environment.apiUrl}/auth/me`).flush({}, { status: 401, statusText: 'x' });
    expect(nav).not.toHaveBeenCalled();
  });
});
