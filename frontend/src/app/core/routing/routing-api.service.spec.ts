import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { OWN_LOADER } from '../api/loading';
import { RoutingApiService } from './routing-api.service';

describe('RoutingApiService', () => {
  let api: RoutingApiService;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(RoutingApiService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('route hace POST a /routes con el cuerpo exacto', async () => {
    const req = { from: { lon: -0.88, lat: 41.65 }, to: { lon: -0.89, lat: 41.64 }, profile: 'carrito' };
    const p = api.route(req);
    const r = http.expectOne(`${environment.apiUrl}/routes`);
    expect(r.request.method).toBe('POST');
    expect(r.request.body).toEqual(req);
    r.flush({ status: 'ok' });
    expect((await p).status).toBe('ok');
  });

  it('profiles devuelve la lista y geocode/reverse usan los parámetros', async () => {
    const pp = api.profiles();
    http.expectOne(`${environment.apiUrl}/profiles`).flush({ profiles: [{ slug: 'carrito' }] });
    expect((await pp)[0]!.slug).toBe('carrito');

    let places: unknown;
    api.geocode('Aljafer').subscribe((r) => (places = r));
    const g = http.expectOne((r) => r.url === `${environment.apiUrl}/geocode`);
    expect(g.request.params.get('q')).toBe('Aljafer');
    g.flush({ results: [{ label: 'A', lon: 1, lat: 2 }] });
    expect(places).toEqual([{ label: 'A', lon: 1, lat: 2 }]);

    const pr = api.reverse({ lon: -0.878, lat: 41.656 });
    const rv = http.expectOne((r) => r.url === `${environment.apiUrl}/geocode/reverse`);
    expect(rv.request.params.get('lon')).toBe('-0.878');
    rv.flush({ label: 'Pilar' });
    expect(await pr).toBe('Pilar');
  });

  it('getMobility y saveMobility usan /me/mobility', async () => {
    const g = api.getMobility();
    http.expectOne(`${environment.apiUrl}/me/mobility`).flush({ profile: null, overrides: {} });
    expect(await g).toEqual({ profile: null, overrides: {} });
    const s = api.saveMobility({ profile: 'carrito', overrides: {} });
    const put = http.expectOne(`${environment.apiUrl}/me/mobility`);
    expect(put.request.method).toBe('PUT');
    put.flush({ profile: 'carrito', overrides: {} });
    await s;
  });

  it('route lleva OWN_LOADER (el botón ya tiene su animación) y profiles no', () => {
    void api.route({ from: { lon: 0, lat: 0 }, to: { lon: 0, lat: 0 }, profile: 'carrito' });
    const r = http.expectOne(`${environment.apiUrl}/routes`);
    expect(r.request.context.get(OWN_LOADER)).toBe(true);
    r.flush({ status: 'ok' });
    void api.profiles();
    const p = http.expectOne(`${environment.apiUrl}/profiles`);
    expect(p.request.context.get(OWN_LOADER)).toBe(false);
    p.flush({ profiles: [] });
  });
});
