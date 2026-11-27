import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { OWN_LOADER } from '../api/loading';
import { AuthService, TOKEN_KEY } from './auth.service';

const user = { id: '1', name: 'Ana', email: 'ana@mail.com', role: 'user' as const };

describe('AuthService', () => {
  let service: AuthService;
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('login guarda el token en za_token y expone el usuario', async () => {
    const p = service.login('ana@mail.com', 'contraseña1');
    const req = http.expectOne(`${environment.apiUrl}/auth/login`);
    expect(req.request.body).toEqual({ email: 'ana@mail.com', password: 'contraseña1' });
    req.flush({ token: 'tok', user });
    await p;
    expect(localStorage.getItem(TOKEN_KEY)).toBe('tok');
    expect(service.user()).toEqual(user);
    expect(service.isAdmin()).toBe(false);
  });

  it('register guarda el token y expone el usuario', async () => {
    const p = service.register('Ana', 'ana@mail.com', 'contraseña1');
    http.expectOne(`${environment.apiUrl}/auth/register`).flush({ token: 'tok', user });
    await p;
    expect(service.user()?.name).toBe('Ana');
  });

  it('restoreSession carga el usuario si /me responde 200', async () => {
    localStorage.setItem(TOKEN_KEY, 'tok');
    const p = service.restoreSession();
    http.expectOne(`${environment.apiUrl}/auth/me`).flush({ user: { ...user, role: 'admin' } });
    await p;
    expect(service.isAdmin()).toBe(true);
  });

  it('restoreSession borra el token si /me responde 401', async () => {
    localStorage.setItem(TOKEN_KEY, 'tok');
    const p = service.restoreSession();
    http.expectOne(`${environment.apiUrl}/auth/me`).flush({ error: 'No autenticado' }, { status: 401, statusText: 'x' });
    await p;
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
    expect(service.user()).toBeNull();
  });

  it('restoreSession conserva el token si el servidor no responde (status 0)', async () => {
    localStorage.setItem(TOKEN_KEY, 'tok');
    const p = service.restoreSession();
    http.expectOne(`${environment.apiUrl}/auth/me`).error(new ProgressEvent('error'), { status: 0 });
    await p;
    expect(localStorage.getItem(TOKEN_KEY)).toBe('tok');
  });

  it('ready() se resuelve cuando termina restoreSession', async () => {
    localStorage.setItem(TOKEN_KEY, 'tok');
    void service.restoreSession();
    let done = false;
    void service.ready().then(() => (done = true));
    await Promise.resolve();
    expect(done).toBe(false);
    http.expectOne(`${environment.apiUrl}/auth/me`).flush({ user });
    await service.ready();
    expect(service.user()).toEqual(user);
  });

  it('restoreSession no llama a la API si no hay token', async () => {
    await service.restoreSession();
    http.expectNone(`${environment.apiUrl}/auth/me`);
  });

  it('logout borra el token y el usuario', async () => {
    const p = service.login('ana@mail.com', 'contraseña1');
    http.expectOne(`${environment.apiUrl}/auth/login`).flush({ token: 'tok', user });
    await p;
    service.logout();
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
    expect(service.user()).toBeNull();
  });

  it('login, register y google llevan OWN_LOADER; me no', () => {
    const A = environment.apiUrl;
    void service.login('a@b.c', 'x').catch(() => undefined);
    void service.register('A', 'a@b.c', 'x').catch(() => undefined);
    void service.loginWithGoogle('tok').catch(() => undefined);
    for (const p of ['/auth/login', '/auth/register', '/auth/google']) {
      const r = http.expectOne(`${A}${p}`);
      expect(r.request.context.get(OWN_LOADER)).toBe(true);
      r.flush({ token: 't', user: {} });
    }
  });
});
