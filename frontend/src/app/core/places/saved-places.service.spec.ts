import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import type { PublicUser } from '../auth/auth.models';
import { AuthService } from '../auth/auth.service';
import { SavedPlacesService } from './saved-places.service';

const URL = `${environment.apiUrl}/me/places`;
const casa = { id: 1, name: 'Casa', label: 'Coso, 1', lon: -0.88, lat: 41.65 };
const ana = { id: 'a', name: 'Ana', email: 'a@m.com', role: 'user' } as PublicUser;
const luis = { ...ana, id: 'l' } as PublicUser;

describe('SavedPlacesService', () => {
  let user: ReturnType<typeof signal<PublicUser | null>>;
  let s: SavedPlacesService;
  let http: HttpTestingController;
  beforeEach(() => {
    user = signal<PublicUser | null>(ana);
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: AuthService, useValue: { user } }],
    });
    s = TestBed.inject(SavedPlacesService);
    http = TestBed.inject(HttpTestingController);
  });

  it('carga, crea, edita y borra actualizando places', async () => {
    const l = s.load();
    http.expectOne(URL).flush({ places: [casa] });
    await l;
    expect(s.places()).toEqual([casa]);

    const c = s.create('Trabajo', { label: 'Pilar', lon: -0.878, lat: 41.656 });
    const req = http.expectOne((r) => r.method === 'POST' && r.url === URL);
    expect(req.request.body).toEqual({ name: 'Trabajo', place: { label: 'Pilar', lon: -0.878, lat: 41.656 } });
    req.flush({ id: 2, name: 'Trabajo', label: 'Pilar', lon: -0.878, lat: 41.656 });
    await c;
    expect(s.places().map((p) => p.name)).toEqual(['Casa', 'Trabajo']);

    const u = s.update(1, { name: 'Hogar' });
    http.expectOne(`${URL}/1`).flush({ ...casa, name: 'Hogar' });
    await u;
    expect(s.places().map((p) => p.name)).toEqual(['Hogar', 'Trabajo']);

    const d = s.remove(2);
    http.expectOne(`${URL}/2`).flush(null, { status: 204, statusText: 'No Content' });
    await d;
    expect(s.places().map((p) => p.name)).toEqual(['Hogar']);
  });

  it('al cambiar de usuario o cerrar sesión, places se vacía', async () => {
    const l = s.load();
    http.expectOne(URL).flush({ places: [casa] });
    await l;
    user.set(luis);
    TestBed.tick();
    expect(s.places()).toEqual([]);
    user.set(null);
    TestBed.tick();
    expect(s.places()).toEqual([]);
  });

  it('sin sesión load() no pide nada; si falla deja []', async () => {
    user.set(null);
    await s.load();
    http.expectNone(URL);
    user.set(ana);
    const l = s.load();
    http.expectOne(URL).flush({}, { status: 500, statusText: 'x' });
    await l;
    expect(s.places()).toEqual([]);
  });

  it('al haber sesión carga los lugares solo, una vez por persona', async () => {
    TestBed.tick();
    http.expectOne(URL).flush({ places: [casa] });
    await Promise.resolve();
    await Promise.resolve();
    expect(s.places()).toEqual([casa]);
    TestBed.tick();
    http.expectNone(URL);
  });
});
