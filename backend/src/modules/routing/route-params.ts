import type { MobilityOverrides, ProfileSettings } from '../../db/schema.js';
import type { MultiPolygon } from './avoid.js';
import type { LonLat } from './zaragoza.js';

export type OrsProfile = 'wheelchair' | 'foot-walking';
/** Nivel de exigencia: el del perfil, silla de ruedas sin límites o simplemente a pie. */
export type RouteLevel = 'profile' | 'wheelchair-basic' | 'walking';

export interface DirectionsBody {
  coordinates: [number, number][];
  instructions: true;
  language: 'es';
  units: 'm';
  extra_info: ['waytype', 'steepness', 'surface'];
  radiuses: [number, number];
  preference?: 'recommended' | 'shortest';
  options?: {
    profile_params?: { restrictions: { maximum_incline?: number; maximum_sloped_kerb?: number } };
    avoid_polygons?: MultiPolygon;
  };
}

export function buildDirectionsBody(
  settings: ProfileSettings,
  overrides: MobilityOverrides,
  from: LonLat,
  to: LonLat,
  level: RouteLevel,
  avoid: MultiPolygon | null = null,
): { orsProfile: OrsProfile; body: DirectionsBody } {
  const result = buildBase(settings, overrides, from, to, level);
  if (avoid) result.body.options = { ...result.body.options, avoid_polygons: avoid };
  return result;
}

function buildBase(
  settings: ProfileSettings,
  overrides: MobilityOverrides,
  from: LonLat,
  to: LonLat,
  level: RouteLevel,
): { orsProfile: OrsProfile; body: DirectionsBody } {
  const body: DirectionsBody = {
    coordinates: [
      [from.lon, from.lat],
      [to.lon, to.lat],
    ],
    instructions: true,
    language: 'es',
    units: 'm',
    extra_info: ['waytype', 'steepness', 'surface'],
    radiuses: [100, 100],
  };

  if (level === 'walking') return { orsProfile: 'foot-walking', body };
  if (level === 'wheelchair-basic') return { orsProfile: 'wheelchair', body };

  if (settings.preference) body.preference = settings.preference;
  if (settings.orsProfile === 'wheelchair') {
    const merged = { ...settings, ...overrides };
    const restrictions: { maximum_incline?: number; maximum_sloped_kerb?: number } = {};
    if (merged.maxInclinePct !== undefined) restrictions.maximum_incline = merged.maxInclinePct;
    if (merged.maxKerbM !== undefined) restrictions.maximum_sloped_kerb = merged.maxKerbM;
    if (Object.keys(restrictions).length) body.options = { profile_params: { restrictions } };
  }
  return { orsProfile: settings.orsProfile, body };
}
