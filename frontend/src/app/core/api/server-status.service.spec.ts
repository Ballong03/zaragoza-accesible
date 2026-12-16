import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { IS_CRAWLER } from '../startup/crawler';
import { serverStatusInterceptor, ServerStatusService, WAKING_AFTER_MS } from './server-status.service';

describe('ServerStatusService', () => {
  let http: HttpClient;
  let ctrl: HttpTestingController;
  let status: ServerStatusService;

  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([serverStatusInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    ctrl = TestBed.inject(HttpTestingController);
    status = TestBed.inject(ServerStatusService);
  });
  afterEach(() => vi.useRealTimers());

  const url = `${environment.apiUrl}/health`;

  it('espera 3000 ms antes de marcar "waking"', () => expect(WAKING_AFTER_MS).toBe(3000));

  it('pasa a "waking" si una petición tarda más de 3000 ms y a "ok" cuando responde', () => {
    http.get(url).subscribe();
    vi.advanceTimersByTime(2999);
    expect(status.status()).toBe('ok');
    vi.advanceTimersByTime(2);
    expect(status.status()).toBe('waking');
    ctrl.expectOne(url).flush({});
    expect(status.status()).toBe('ok');
  });

  it('pasa a "down" ante un error de red (status 0)', () => {
    http.get(url).subscribe({ error: () => undefined });
    ctrl.expectOne(url).error(new ProgressEvent('error'), { status: 0 });
    expect(status.status()).toBe('down');
  });

  it('un error HTTP del servidor (400) cuenta como servidor disponible', () => {
    http.get(url).subscribe({ error: () => undefined });
    ctrl.expectOne(url).flush({}, { status: 400, statusText: 'x' });
    expect(status.status()).toBe('ok');
  });

  it('no afecta a peticiones fuera de apiUrl', () => {
    http.get('https://otro.es/x').subscribe({ error: () => undefined });
    ctrl.expectOne('https://otro.es/x').error(new ProgressEvent('error'), { status: 0 });
    expect(status.status()).toBe('ok');
  });
});

describe('ServerStatusService con un robot de buscador', () => {
  it('no muestra avisos de servidor dormido o caído', () => {
    TestBed.configureTestingModule({ providers: [{ provide: IS_CRAWLER, useValue: true }] });
    const status = TestBed.inject(ServerStatusService);
    status.set('waking');
    expect(status.status()).toBe('ok');
    status.set('down');
    expect(status.status()).toBe('ok');
  });
});
