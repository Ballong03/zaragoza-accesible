import { describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config.js';

const secret = 'x'.repeat(32);
const base = { DATABASE_URL: 'postgres://x', JWT_SECRET: secret, ORS_API_KEY: 'k' };

describe('loadConfig', () => {
  it('falla si falta DATABASE_URL', () =>
    expect(() => loadConfig({ JWT_SECRET: secret, ORS_API_KEY: 'k' })).toThrow(/DATABASE_URL/));

  it('falla si falta JWT_SECRET', () =>
    expect(() => loadConfig({ DATABASE_URL: 'postgres://x', ORS_API_KEY: 'k' })).toThrow(
      /JWT_SECRET/,
    ));

  it('falla si JWT_SECRET tiene menos de 32 caracteres', () =>
    expect(() => loadConfig({ ...base, JWT_SECRET: 'corto' })).toThrow(/JWT_SECRET/));

  it('lee CORS_ORIGINS separado por comas', () =>
    expect(loadConfig({ ...base, CORS_ORIGINS: 'http://a.com, http://b.com' }).corsOrigins).toEqual(
      ['http://a.com', 'http://b.com'],
    ));

  it('usa el puerto 3000 y development por defecto', () => {
    const c = loadConfig(base);
    expect(c.port).toBe(3000);
    expect(c.nodeEnv).toBe('development');
  });

  it('falla si falta ORS_API_KEY', () =>
    expect(() => loadConfig({ DATABASE_URL: 'postgres://x', JWT_SECRET: secret })).toThrow(
      /ORS_API_KEY/,
    ));

  it('usa https://api.heigit.org como ORS_BASE_URL por defecto', () =>
    expect(loadConfig(base).orsBaseUrl).toBe('https://api.heigit.org'));
});
