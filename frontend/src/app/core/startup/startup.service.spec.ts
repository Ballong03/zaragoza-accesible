import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { OWN_LOADER } from '../api/loading';
import { IS_CRAWLER } from './crawler';
import { StartupService } from './startup.service';

const HEALTH = `${environment.apiUrl}/health`;

describe('StartupService', () => {
  let s: StartupService;
  let http: HttpTestingController;
  const visibleLog: boolean[] = [];

  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    s = TestBed.inject(StartupService);
    http = TestBed.inject(HttpTestingController);
    visibleLog.length = 0;
  });
  afterEach(() => vi.useRealTimers());

  const advance = (ms: number) => {
    for (let t = 0; t < ms; t += 50) {
      vi.advanceTimersByTime(50);
      visibleLog.push(s.visible());
    }
  };
  const ok = () => http.expectOne(HEALTH).flush({ status: 'ok' });

  it('si /health responde antes de 1 s no se muestra nunca', () => {
    s.start();
    const req = http.expectOne(HEALTH);
    expect(req.request.context.get(OWN_LOADER)).toBe(true);
    advance(600);
    req.flush({ status: 'ok' });
    advance(3000);
    expect(visibleLog.every((v) => !v)).toBe(true);
    expect(s.state()).toBe('ready');
  });

  it('si tarda más de 1 s pasa a waiting, visible y anuncia «Despertando el servidor, puede tardar hasta un minuto»', () => {
    s.start();
    advance(900);
    expect(s.visible()).toBe(false);
    advance(200);
    expect(s.state()).toBe('waiting');
    expect(s.visible()).toBe(true);
    expect(s.announcement()).toBe('Despertando el servidor, puede tardar hasta un minuto');
    expect(s.message()).toBe('Despertando el servidor…');
  });

  it('los mensajes cambian cada 4 s y se quedan en «Ya casi está…»', () => {
    s.start();
    advance(1000);
    advance(4000);
    expect(s.message()).toBe('Preparando el mapa de Zaragoza…');
    advance(4000);
    expect(s.message()).toBe('Cargando avisos y obras…');
    advance(4000);
    expect(s.message()).toBe('Ya casi está…');
    advance(12000);
    expect(s.message()).toBe('Ya casi está…');
  });

  it('canSkip a los 10 s; skip() oculta al momento y no vuelve a mostrarse aunque luego falle', () => {
    s.start();
    advance(9000);
    expect(s.canSkip()).toBe(false);
    advance(1100);
    expect(s.canSkip()).toBe(true);
    s.skip();
    expect(s.visible()).toBe(false);
    http.expectOne(HEALTH).error(new ProgressEvent('error'), { status: 0 });
    advance(1000);
    expect(s.state()).toBe('down');
    expect(s.visible()).toBe(false);
  });

  it('un 503 se reintenta a los 3 s sin pasar a down', () => {
    s.start();
    http.expectOne(HEALTH).flush({ status: 'error' }, { status: 503, statusText: 'Unavailable' });
    advance(2900);
    http.expectNone(HEALTH);
    advance(200);
    expect(s.state()).not.toBe('down');
    ok();
    expect(s.state()).toBe('ready');
  });

  it('status 0 → down con «No se puede conectar con el servidor.»; retry() vuelve a waiting', () => {
    s.start();
    http.expectOne(HEALTH).error(new ProgressEvent('error'), { status: 0 });
    expect(s.state()).toBe('down');
    expect(s.visible()).toBe(true);
    expect(s.announcement()).toBe('No se puede conectar con el servidor.');
    s.retry();
    expect(s.state()).toBe('waiting');
    ok();
    expect(s.state()).toBe('ready');
  });

  it('tras un fallo temprano y retry() se puede salir siempre (canSkip)', () => {
    s.start();
    http.expectOne(HEALTH).error(new ProgressEvent('error'), { status: 0 });
    s.retry();
    expect(s.canSkip()).toBe(true);
  });

  it('90 s sin éxito → down', () => {
    s.start();
    advance(89_000);
    expect(s.state()).toBe('waiting');
    advance(1100);
    expect(s.state()).toBe('down');
  });

  it('al responder tras mostrarse: progress 100, anuncia «Listo», sigue visible hasta cumplir 800 ms y 400 ms de fundido', () => {
    s.start();
    advance(1100);
    ok();
    expect(s.state()).toBe('ready');
    expect(s.progress()).toBe(100);
    expect(s.announcement()).toBe('Listo');
    expect(s.visible()).toBe(true);
    advance(650);
    expect(s.leaving()).toBe(false);
    advance(100);
    expect(s.leaving()).toBe(true);
    expect(s.visible()).toBe(true);
    advance(450);
    expect(s.visible()).toBe(false);
  });

  it('progress sube hacia 90 y nunca pasa de 90 antes de ready', () => {
    s.start();
    advance(2000);
    const early = s.progress();
    advance(20_000);
    expect(s.progress()).toBeGreaterThan(early);
    advance(60_000);
    expect(s.progress()).toBeLessThanOrEqual(90);
    expect(s.progress()).toBeGreaterThan(80);
  });
});

describe('StartupService con un robot de buscador', () => {
  it('no comprueba el servidor ni muestra la pantalla de arranque', () => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: IS_CRAWLER, useValue: true }],
    });
    const s = TestBed.inject(StartupService);
    const http = TestBed.inject(HttpTestingController);
    s.start();
    http.expectNone(HEALTH);
    vi.advanceTimersByTime(120_000);
    expect(s.state()).toBe('ready');
    expect(s.visible()).toBe(false);
    http.verify();
    vi.useRealTimers();
  });
});
