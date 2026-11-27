import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { OWN_LOADER } from '../api/loading';
import { AdminApiService } from './admin-api.service';

describe('AdminApiService', () => {
  let api: AdminApiService;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(AdminApiService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  const A = environment.apiUrl;

  it('updateUser hace PATCH /admin/users/:id con el cuerpo exacto', async () => {
    const p = api.updateUser('u1', { blocked: true });
    const r = http.expectOne(`${A}/admin/users/u1`);
    expect(r.request.method).toBe('PATCH');
    expect(r.request.body).toEqual({ blocked: true });
    r.flush({ id: 'u1' });
    await p;
  });

  it('users envía q, role, blocked y page como parámetros (sin los vacíos)', async () => {
    const p = api.users({ q: 'ana', role: 'admin', blocked: '', page: 2 });
    const r = http.expectOne((req) => req.url === `${A}/admin/users`);
    expect(r.request.params.get('q')).toBe('ana');
    expect(r.request.params.get('role')).toBe('admin');
    expect(r.request.params.has('blocked')).toBe(false);
    expect(r.request.params.get('page')).toBe('2');
    r.flush({ items: [], total: 0, page: 2, pageSize: 20 });
    await p;
  });

  it('CRUD de tipos y perfiles y stats usan sus rutas', async () => {
    const calls: [string, string][] = [];
    const run = async (p: Promise<unknown>, method: string, url: string, body: object | null = {}) => {
      const r = http.expectOne(url);
      calls.push([r.request.method, url]);
      expect(r.request.method).toBe(method);
      r.flush(body, method === 'DELETE' ? { status: 204, statusText: 'No Content' } : {});
      await p;
    };
    await run(api.stats(), 'GET', `${A}/admin/stats`);
    await run(api.reportTypes(), 'GET', `${A}/admin/report-types`, { types: [] });
    await run(api.createType({ name: 'X x', icon: '🌳', blocksPath: false, radiusM: 0, active: true }), 'POST', `${A}/admin/report-types`);
    await run(api.updateType(3, { active: false }), 'PATCH', `${A}/admin/report-types/3`);
    await run(api.deleteType(3), 'DELETE', `${A}/admin/report-types/3`, null);
    await run(api.profiles(), 'GET', `${A}/admin/profiles`, { profiles: [] });
    await run(api.createProfile({ name: 'P p', icon: '🛴', description: '', settings: { orsProfile: 'foot-walking' }, active: true }), 'POST', `${A}/admin/profiles`);
    await run(api.updateProfile(4, { active: false }), 'PATCH', `${A}/admin/profiles/4`);
    await run(api.deleteProfile(4), 'DELETE', `${A}/admin/profiles/4`, null);
    expect(calls).toHaveLength(9);
  });

  it('usuarios y borrar tipo o perfil no tienen animación propia: no llevan OWN_LOADER', () => {
    void api.users({});
    void api.updateUser('u9', { blocked: true });
    void api.deleteType(3);
    void api.deleteProfile(4);
    for (const url of [`${A}/admin/users`, `${A}/admin/users/u9`, `${A}/admin/report-types/3`, `${A}/admin/profiles/4`]) {
      const r = http.expectOne(url);
      expect(r.request.context.get(OWN_LOADER)).toBe(false);
      r.flush({});
    }
  });

  it('las llamadas del Back-Office con animación propia llevan OWN_LOADER; stats no', () => {
    void api.stats();
    const st = http.expectOne(`${A}/admin/stats`);
    expect(st.request.context.get(OWN_LOADER)).toBe(false);
    st.flush({});
    void api.createType({ name: 'x' } as never);
    const r = http.expectOne(`${A}/admin/report-types`);
    expect(r.request.context.get(OWN_LOADER)).toBe(true);
    r.flush({});
  });
});
