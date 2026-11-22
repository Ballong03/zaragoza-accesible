import { describe, expect, it } from 'vitest';
import {
  DATA_NOTICE,
  toRouteResult,
  type OrsGeojson,
} from '../src/modules/routing/route-analysis.js';
import { fixture } from './helpers/fixtures.js';

const ok = fixture<OrsGeojson>('ors-wheelchair-ok');
const withSteps = fixture<OrsGeojson>('ors-with-steps');
const steep = fixture<OrsGeojson>('ors-walking-pilar-aljaferia');

describe('toRouteResult', () => {
  it('extrae distancia, duración, geometría [lon,lat] y pasos en español', () => {
    const r = toRouteResult(ok, { profileSlug: 'silla-ruedas', status: 'ok' });
    expect(r.status).toBe('ok');
    expect(r.profile).toBe('silla-ruedas');
    expect(Math.round(r.distanceM)).toBe(958);
    expect(r.durationS).toBeGreaterThan(0);
    expect(r.geometry[0]![0]).toBeCloseTo(-0.88, 1);
    expect(r.geometry[0]![1]).toBeCloseTo(41.65, 1);
    expect(r.steps).toHaveLength(13);
    expect(r.steps[0]).toEqual({
      instruction: expect.stringMatching(/^[A-ZÁÉÍÓÚ]/),
      name: expect.any(String),
      distanceM: expect.any(Number),
      durationS: expect.any(Number),
    });
    expect(r.warnings).toEqual([]);
  });

  it('suma los metros de escaleras (waytype 8) en un aviso "steps"', () => {
    const r = toRouteResult(withSteps, { profileSlug: 'silla-ruedas', status: 'fallback' });
    expect(r.warnings).toEqual([
      { kind: 'steps', distanceM: 19, message: 'La ruta incluye escaleras (≈ 19 m).' },
    ]);
  });

  it('marca "steep" solo los tramos cuya clase supera maxInclinePct', () => {
    const r6 = toRouteResult(steep, {
      profileSlug: 'silla-ruedas',
      status: 'fallback',
      maxInclinePct: 6,
    });
    expect(r6.warnings).toEqual([
      {
        kind: 'steep',
        distanceM: 201,
        message: 'La ruta tiene tramos con más pendiente de la que indicaste (≈ 201 m).',
      },
    ]);
    // con un límite del 8 % la clase 3 (7-9 %) tampoco se marca, porque su límite inferior (7) no lo supera
    expect(
      toRouteResult(steep, { profileSlug: 'carrito', status: 'fallback', maxInclinePct: 8 })
        .warnings,
    ).toEqual([]);
    expect(toRouteResult(steep, { profileSlug: 'x', status: 'fallback' }).warnings).toEqual([]);
  });

  it('calcula unknownSurfacePct y pone el dataNotice literal de §7.4', () => {
    const r = toRouteResult(ok, { profileSlug: 'silla-ruedas', status: 'ok' });
    expect(r.unknownSurfacePct).toBe(20);
    expect(r.dataNotice).toBe(
      'Ruta calculada con datos de OpenStreetMap y avisos de la comunidad. Algunos tramos pueden no tener información de accesibilidad completa.',
    );
    expect(DATA_NOTICE).toBe(r.dataNotice);
  });
});
