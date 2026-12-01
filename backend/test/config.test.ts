import { describe, expect, it } from 'vitest';
import { endOfDayInMadrid, loadConfig } from '../src/config.js';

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

  it('PHOTO_STORAGE local por defecto con PHOTOS_DIR ./uploads', () => {
    const c = loadConfig(base);
    expect(c.photoStorage).toBe('local');
    expect(c.photosDir).toBe('./uploads');
  });

  it('PHOTO_STORAGE=supabase sin SUPABASE_SERVICE_ROLE_KEY → error que la nombra', () => {
    expect(() =>
      loadConfig({ ...base, PHOTO_STORAGE: 'supabase', SUPABASE_URL: 'https://x.supabase.co' }),
    ).toThrow(/SUPABASE_SERVICE_ROLE_KEY/);
    expect(() => loadConfig({ ...base, PHOTO_STORAGE: 'supabase' })).toThrow(/SUPABASE_URL/);
  });

  it('sin GEMINI_API_KEY la IA queda desactivada (geminiApiKey undefined)', () =>
    expect(loadConfig(base).geminiApiKey).toBeUndefined());

  it('EVALUATOR_ACCESS_KEY: opcional; corta o sin fecha válida → error', () => {
    expect(loadConfig(base).evaluatorAccess).toBeUndefined();
    expect(() =>
      loadConfig({ ...base, EVALUATOR_ACCESS_KEY: 'corta', EVALUATOR_ACCESS_UNTIL: '2027-03-31' }),
    ).toThrow('EVALUATOR_ACCESS_KEY');
    expect(() => loadConfig({ ...base, EVALUATOR_ACCESS_KEY: 'k'.repeat(32) })).toThrow(
      'EVALUATOR_ACCESS_UNTIL',
    );
    const c = loadConfig({
      ...base,
      EVALUATOR_ACCESS_KEY: 'k'.repeat(32),
      EVALUATOR_ACCESS_UNTIL: '2027-03-31',
    });
    expect(c.evaluatorAccess?.email).toBe('evaluador@zaragoza-a-paso.invalid');
    expect(() =>
      loadConfig({
        ...base,
        EVALUATOR_ACCESS_KEY: 'k'.repeat(32),
        EVALUATOR_ACCESS_UNTIL: '2027-02-30',
      }),
    ).toThrow('EVALUATOR_ACCESS_UNTIL');
  });

  it('el enlace vale hasta las 23:59:59 de Madrid (horario de invierno y de verano)', () => {
    expect(endOfDayInMadrid('2027-02-14').toISOString()).toBe('2027-02-14T22:59:59.000Z');
    expect(endOfDayInMadrid('2027-03-31').toISOString()).toBe('2027-03-31T21:59:59.000Z');
  });

  it('GOOGLE_CLIENT_ID es opcional y se lee recortado', () => {
    expect(loadConfig(base).googleClientId).toBeUndefined();
    expect(
      loadConfig({ ...base, GOOGLE_CLIENT_ID: '  id.apps.googleusercontent.com ' }).googleClientId,
    ).toBe('id.apps.googleusercontent.com');
  });

  it('GEMINI_MODEL por defecto es gemini-3.5-flash-lite con gemini-3.5-flash de respaldo', () =>
    expect(loadConfig(base).geminiModels).toEqual(['gemini-3.5-flash-lite', 'gemini-3.5-flash']));

  it('GEMINI_MODEL admite una lista separada por comas', () => {
    const c = loadConfig({ ...base, GEMINI_API_KEY: 'g', GEMINI_MODEL: 'a, b' });
    expect(c.geminiApiKey).toBe('g');
    expect(c.geminiModels).toEqual(['a', 'b']);
  });
});
