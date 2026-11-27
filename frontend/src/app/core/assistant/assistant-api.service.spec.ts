import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { OWN_LOADER } from '../api/loading';
import { AssistantApiService, MAX_HISTORY } from './assistant-api.service';
import type { ChatTurn } from './assistant.models';

describe('AssistantApiService', () => {
  let api: AssistantApiService;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(AssistantApiService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('ask recorta history a los 6 últimos turnos', async () => {
    const history: ChatTurn[] = Array.from({ length: 9 }, (_, i) => ({
      role: i % 2 ? 'assistant' : 'user',
      text: `t${i}`,
    }));
    const p = api.ask({ message: 'hola', history, profileSlug: 'carrito' });
    const req = http.expectOne(`${environment.apiUrl}/assistant`);
    expect(req.request.method).toBe('POST');
    expect(MAX_HISTORY).toBe(6);
    expect(req.request.body.history.map((t: ChatTurn) => t.text)).toEqual(['t3', 't4', 't5', 't6', 't7', 't8']);
    expect(req.request.body.message).toBe('hola');
    expect(req.request.body.profileSlug).toBe('carrito');
    req.flush({ kind: 'question', text: '¿A dónde?' });
    expect(await p).toEqual({ kind: 'question', text: '¿A dónde?' });
  });

  it('ask lleva OWN_LOADER (el asistente ya tiene su animación)', () => {
    void api.ask({ message: 'hola', history: [] } as never);
    const r = http.expectOne(`${environment.apiUrl}/assistant`);
    expect(r.request.context.get(OWN_LOADER)).toBe(true);
    r.flush({});
  });
});
