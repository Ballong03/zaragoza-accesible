import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { OWN_LOADER } from '../api/loading';
import { ReportsApiService } from './reports-api.service';

describe('ReportsApiService', () => {
  let api: ReportsApiService;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(ReportsApiService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('create envía FormData a POST /reports', async () => {
    const fd = new FormData();
    fd.set('type', 'obras');
    const p = api.create(fd);
    const r = http.expectOne(`${environment.apiUrl}/reports`);
    expect(r.request.method).toBe('POST');
    expect(r.request.body).toBe(fd);
    r.flush({ id: '1' });
    expect((await p).id).toBe('1');
  });

  it('types, active y mine leen sus listas', async () => {
    const t = api.types();
    http.expectOne(`${environment.apiUrl}/report-types`).flush({ types: [{ slug: 'obras' }] });
    expect((await t)[0]!.slug).toBe('obras');
    const a = api.active();
    http.expectOne(`${environment.apiUrl}/reports/active`).flush({ reports: [] });
    expect(await a).toEqual([]);
    const m = api.mine();
    http.expectOne(`${environment.apiUrl}/reports/mine`).flush({ reports: [] });
    expect(await m).toEqual([]);
  });

  it('acciones de administración usan las rutas y cuerpos correctos', async () => {
    const l = api.adminList('revisar');
    http.expectOne(`${environment.apiUrl}/admin/reports?status=revisar`).flush({ reports: [] });
    await l;
    const ac = api.accept('r1', '2026-12-31');
    const req = http.expectOne(`${environment.apiUrl}/admin/reports/r1/accept`);
    expect(req.request.body).toEqual({ expectedEndDate: '2026-12-31' });
    req.flush({});
    await ac;
    const rj = api.reject('r1');
    http.expectOne(`${environment.apiUrl}/admin/reports/r1/reject`).flush(null, { status: 204, statusText: 'No Content' });
    await rj;
    const rs = api.resolve('r1');
    http.expectOne(`${environment.apiUrl}/admin/reports/r1/resolve`).flush({});
    await rs;
    const an = api.analyze('r1');
    const anReq = http.expectOne(`${environment.apiUrl}/admin/reports/r1/analyze`);
    expect(anReq.request.method).toBe('POST');
    anReq.flush({});
    await an;
    const rm = api.remove('r1');
    const del = http.expectOne(`${environment.apiUrl}/admin/reports/r1`);
    expect(del.request.method).toBe('DELETE');
    del.flush(null, { status: 204, statusText: 'No Content' });
    await rm;
  });

  it('photoBlobUrl pide la foto como blob y devuelve una URL de objeto', async () => {
    const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:foto');
    const p = api.photoBlobUrl('r1');
    const r = http.expectOne(`${environment.apiUrl}/reports/r1/photo`);
    expect(r.request.responseType).toBe('blob');
    r.flush(new Blob(['x'], { type: 'image/webp' }));
    expect(await p).toBe('blob:foto');
    create.mockRestore();
  });

  it('create, mine y las acciones de moderación llevan OWN_LOADER; active no', () => {
    const A = environment.apiUrl;
    void api.create(new FormData());
    void api.mine();
    void api.adminList('pendiente');
    void api.accept('r1');
    void api.active();
    for (const [url, own] of [
      [`${A}/reports`, true],
      [`${A}/reports/mine`, true],
      [`${A}/admin/reports?status=pendiente`, true],
      [`${A}/admin/reports/r1/accept`, true],
      [`${A}/reports/active`, false],
    ] as const) {
      const r = http.expectOne(url);
      expect(r.request.context.get(OWN_LOADER)).toBe(own);
      r.flush({ reports: [] });
    }
  });
});
