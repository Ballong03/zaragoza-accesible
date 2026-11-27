import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { LoadingService, loadingInterceptor, ownLoader } from './loading';

describe('barra de carga global', () => {
  let http: HttpClient;
  let ctrl: HttpTestingController;
  let loading: LoadingService;
  const api = (p: string) => `${environment.apiUrl}${p}`;

  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([loadingInterceptor])), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpClient);
    ctrl = TestBed.inject(HttpTestingController);
    loading = TestBed.inject(LoadingService);
  });
  afterEach(() => vi.useRealTimers());

  it('una petición de 300 ms no enciende la barra', () => {
    http.get(api('/a')).subscribe();
    vi.advanceTimersByTime(300);
    ctrl.expectOne(api('/a')).flush({});
    vi.advanceTimersByTime(500);
    expect(loading.active()).toBe(false);
  });

  it('una de 500 ms la enciende a los 400 ms y la apaga al terminar', () => {
    http.get(api('/a')).subscribe();
    vi.advanceTimersByTime(390);
    expect(loading.active()).toBe(false);
    vi.advanceTimersByTime(20);
    expect(loading.active()).toBe(true);
    ctrl.expectOne(api('/a')).flush({});
    expect(loading.active()).toBe(false);
  });

  it('dos peticiones solapadas: se apaga cuando acaban las dos, también si una falla', () => {
    http.get(api('/a')).subscribe({ error: () => undefined });
    http.get(api('/b')).subscribe();
    vi.advanceTimersByTime(500);
    ctrl.expectOne(api('/a')).flush('x', { status: 500, statusText: 'Error' });
    expect(loading.active()).toBe(true);
    ctrl.expectOne(api('/b')).flush({});
    expect(loading.active()).toBe(false);
  });

  it('las peticiones con OWN_LOADER y las que no son de la API no cuentan', () => {
    http.get(api('/a'), { context: ownLoader() }).subscribe();
    http.get('https://otra.example/x').subscribe();
    vi.advanceTimersByTime(1000);
    expect(loading.active()).toBe(false);
    ctrl.expectOne(api('/a')).flush({});
    ctrl.expectOne('https://otra.example/x').flush({});
  });

  it('una petición cancelada también descuenta', () => {
    const sub = http.get(api('/a')).subscribe();
    vi.advanceTimersByTime(500);
    expect(loading.active()).toBe(true);
    sub.unsubscribe();
    expect(loading.active()).toBe(false);
  });
});
