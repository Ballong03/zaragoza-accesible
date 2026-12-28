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
    // ORS da 13 pasos; los de menos de 15 m se juntan con el siguiente.
    expect(r.steps).toHaveLength(11);
    // Salvo la salida, la llegada y el último antes de llegar (no se junta con la llegada).
    for (const st of r.steps.slice(1, -2)) expect(st.distanceM).toBeGreaterThanOrEqual(15);
    // De tú, no de usted.
    expect(r.steps.map((x) => x.instruction).join(' ')).not.toMatch(/\bGire\b|su destino/);
    expect(r.steps[0]).toEqual({
      instruction: expect.stringMatching(/^[A-ZÁÉÍÓÚ]/),
      name: expect.any(String),
      distanceM: expect.any(Number),
      durationS: expect.any(Number),
      type: expect.any(Number),
      at: [expect.any(Number), expect.any(Number)],
    });
    expect(r.warnings).toEqual([]);
  });

  it('cada paso lleva la maniobra de ORS y el punto donde empieza', () => {
    const r = toRouteResult(withSteps, { profileSlug: 'carrito', status: 'fallback' });
    const raw = withSteps.features[0]!.properties.segments[0]!.steps;
    expect(r.steps[0]!.type).toBe(11);
    expect(r.steps[1]!.type).toBe(0);
    const g = withSteps.features[0]!.geometry.coordinates;
    expect(r.steps[1]!.at).toEqual(g[raw[1]!.way_points![0]]);
  });

  it('sitúa cada tramo de escaleras: punto de inicio, metros y paso en el que está', () => {
    const r = toRouteResult(withSteps, { profileSlug: 'carrito', status: 'fallback' });
    const g = withSteps.features[0]!.geometry.coordinates;
    const raw = withSteps.features[0]!.properties.segments[0]!.steps;
    expect(r.stairs).toHaveLength(1);
    const s = r.stairs[0]!;
    expect(s.at).toEqual(g[14]);
    expect(s.distanceM).toBeGreaterThan(5);
    expect(s.distanceM).toBeLessThan(40);
    const step = raw[s.stepIndex]!;
    expect(step.way_points![0]).toBeLessThanOrEqual(14);
    expect(step.way_points![1]).toBeGreaterThan(14);
  });

  it('sin escaleras, stairs está vacío', () => {
    expect(toRouteResult(ok, { profileSlug: 'silla-ruedas', status: 'ok' }).stairs).toEqual([]);
  });

  it('con la velocidad del perfil, la duración es distancia ÷ velocidad (a 3,6 km/h, 1 m/s)', () => {
    const r = toRouteResult(ok, { profileSlug: 'silla-ruedas', status: 'ok', speedKmh: 3.6 });
    expect(r.durationS).toBeCloseTo(r.distanceM, 5);
    const sum = r.steps.reduce((t, st) => t + st.durationS, 0);
    expect(sum).toBeCloseTo(r.distanceM, 0);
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
