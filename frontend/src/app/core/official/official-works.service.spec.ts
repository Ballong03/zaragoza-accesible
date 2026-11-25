import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { OfficialWorksService } from './official-works.service';

describe('OfficialWorksService', () => {
  it('works() lee /official-works', async () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const api = TestBed.inject(OfficialWorksService);
    const http = TestBed.inject(HttpTestingController);
    const p = api.works();
    http.expectOne(`${environment.apiUrl}/official-works`).flush({ works: [{ id: 'zgz-1' }] });
    expect(await p).toEqual([{ id: 'zgz-1' }]);
    http.verify();
  });
});
