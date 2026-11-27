import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { OWN_LOADER } from '../api/loading';
import { officialDetails } from './official-format';
import { OfficialLayersService } from './official-layers.service';
import type { OfficialFeature } from './official.models';

describe('OfficialLayersService', () => {
  let api: OfficialLayersService;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(OfficialLayersService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('layers() lee /official-layers', async () => {
    const p = api.layers();
    http.expectOne(`${environment.apiUrl}/official-layers`).flush({ layers: [] });
    expect(await p).toEqual([]);
  });

  it('features() pide cada capa una sola vez por sesión', async () => {
    const a = api.features('aseos');
    const b = api.features('aseos');
    http.expectOne(`${environment.apiUrl}/official-layers/aseos/features`).flush({ features: [{ id: 1 }] });
    expect(await a).toEqual([{ id: 1 }]);
    expect(await b).toEqual([{ id: 1 }]);
    expect(await api.features('aseos')).toEqual([{ id: 1 }]);
  });

  it('si la carga falla, la siguiente vez se vuelve a pedir', async () => {
    const a = api.features('obras');
    http.expectOne(`${environment.apiUrl}/official-layers/obras/features`).flush({}, { status: 500, statusText: 'x' });
    await expect(a).rejects.toBeTruthy();
    const b = api.features('obras');
    http.expectOne(`${environment.apiUrl}/official-layers/obras/features`).flush({ features: [] });
    expect(await b).toEqual([]);
  });
  it('features() lleva OWN_LOADER (la casilla muestra su círculo)', () => {
    void api.features('aseos');
    const r = http.expectOne(`${environment.apiUrl}/official-layers/aseos/features`);
    expect(r.request.context.get(OWN_LOADER)).toBe(true);
    r.flush({ features: [] });
  });
});

describe('officialDetails', () => {
  const f = (properties: OfficialFeature['properties']): OfficialFeature => ({ id: 1, lon: 0, lat: 0, title: 't', address: 'a', properties, line: null });
  it('obras: tipo, tramo, motivo, fechas y observaciones', () => {
    expect(
      officialDetails('obras', f({ tipo: 'Cortes de Tráfico', tramo: 'Entre 1 y 9', motivo: 'Reforma', inicio: '2025-07-09', fin: '2027-02-26', observaciones: 'Doble sentido' })),
    ).toEqual([
      'Tipo: Cortes de Tráfico',
      'Tramo: Entre 1 y 9',
      'Motivo: Reforma',
      'Del 09/07/2025 al 26/02/2027',
      'Doble sentido',
    ]);
  });
  it('aparcamiento: plazas en singular o plural, horario y tipo de reserva', () => {
    expect(officialDetails('aparcamiento-pmr', f({ plazas: 1, horario: 'permanente', tipoReserva: 'R14' }))).toEqual([
      '1 plaza',
      'Horario: permanente',
      'R14',
    ]);
    expect(officialDetails('aparcamiento-pmr', f({ plazas: 3, horario: null, tipoReserva: null }))).toEqual(['3 plazas']);
  });
  it('aseos: horario y accesibilidad si la hay', () => {
    expect(officialDetails('aseos', f({ horario: '9 a 21', accesibilidad: null }))).toEqual(['Horario: 9 a 21']);
  });
});
