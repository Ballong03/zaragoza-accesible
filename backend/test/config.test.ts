import { describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config.js';

const secret = 'x'.repeat(32);

describe('loadConfig', () => {
  it('falla si falta DATABASE_URL', () =>
    expect(() => loadConfig({ JWT_SECRET: secret })).toThrow(/DATABASE_URL/));

  it('falla si falta JWT_SECRET', () =>
    expect(() => loadConfig({ DATABASE_URL: 'postgres://x' })).toThrow(/JWT_SECRET/));

  it('falla si JWT_SECRET tiene menos de 32 caracteres', () =>
    expect(() => loadConfig({ DATABASE_URL: 'postgres://x', JWT_SECRET: 'corto' })).toThrow(
      /JWT_SECRET/,
    ));

  it('lee CORS_ORIGINS separado por comas', () =>
    expect(
      loadConfig({
        DATABASE_URL: 'postgres://x',
        JWT_SECRET: secret,
        CORS_ORIGINS: 'http://a.com, http://b.com',
      }).corsOrigins,
    ).toEqual(['http://a.com', 'http://b.com']));

  it('usa el puerto 3000 y development por defecto', () => {
    const c = loadConfig({ DATABASE_URL: 'postgres://x', JWT_SECRET: secret });
    expect(c.port).toBe(3000);
    expect(c.nodeEnv).toBe('development');
  });
});
