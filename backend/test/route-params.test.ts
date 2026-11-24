import { describe, expect, it } from 'vitest';
import type { ProfileSettings } from '../src/db/schema.js';
import { buildDirectionsBody } from '../src/modules/routing/route-params.js';

const from = { lon: -0.8834, lat: 41.6517 };
const to = { lon: -0.8835, lat: 41.6468 };
const silla: ProfileSettings = { orsProfile: 'wheelchair', maxInclinePct: 6, maxKerbM: 0.03 };

describe('buildDirectionsBody', () => {
  it('silla-ruedas → wheelchair con maximum_incline 6 y maximum_sloped_kerb 0.03', () => {
    const { orsProfile, body } = buildDirectionsBody(silla, {}, from, to, 'profile');
    expect(orsProfile).toBe('wheelchair');
    expect(body.options).toEqual({
      profile_params: { restrictions: { maximum_incline: 6, maximum_sloped_kerb: 0.03 } },
    });
  });

  it('los overrides del usuario sustituyen solo los valores que indican', () => {
    const { body } = buildDirectionsBody(silla, { maxKerbM: 0.06 }, from, to, 'profile');
    expect(body.options?.profile_params?.restrictions).toEqual({
      maximum_incline: 6,
      maximum_sloped_kerb: 0.06,
    });
  });

  it('persona-mayor añade preference "shortest"', () => {
    const { body } = buildDirectionsBody(
      { ...silla, maxKerbM: 0.06, preference: 'shortest' },
      {},
      from,
      to,
      'profile',
    );
    expect(body.preference).toBe('shortest');
  });

  it('baja-vision → foot-walking sin options', () => {
    const { orsProfile, body } = buildDirectionsBody(
      { orsProfile: 'foot-walking' },
      {},
      from,
      to,
      'profile',
    );
    expect(orsProfile).toBe('foot-walking');
    expect(body.options).toBeUndefined();
  });

  it('level wheelchair-basic quita las restricciones y level walking usa foot-walking', () => {
    const basic = buildDirectionsBody(silla, {}, from, to, 'wheelchair-basic');
    expect(basic.orsProfile).toBe('wheelchair');
    expect(basic.body.options).toBeUndefined();
    expect(buildDirectionsBody(silla, {}, from, to, 'walking').orsProfile).toBe('foot-walking');
  });

  it('siempre envía coordenadas [lon,lat], instructions, language es, units m, extra_info y radiuses [100,100]', () => {
    const { body } = buildDirectionsBody(silla, {}, from, to, 'walking');
    expect(body).toMatchObject({
      coordinates: [
        [-0.8834, 41.6517],
        [-0.8835, 41.6468],
      ],
      instructions: true,
      language: 'es',
      units: 'm',
      extra_info: ['waytype', 'steepness', 'surface'],
      radiuses: [100, 100],
    });
  });
});
