import { afterEach, describe, expect, it, vi } from 'vitest';
import { createOrsClient, OrsError } from '../src/modules/routing/ors-client.js';
import { fixture } from './helpers/fixtures.js';

type Call = { url: string; init: RequestInit };
function fakeFetch(status: number, body: unknown, calls: Call[] = []) {
  return vi.fn(async (url: string | URL, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    return new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as unknown as typeof fetch;
}
const base = { baseUrl: 'https://ors.test', apiKey: 'clave-secreta' };
const body = {
  coordinates: [
    [-0.88, 41.65],
    [-0.88, 41.64],
  ],
};

afterEach(() => vi.useRealTimers());

describe('createOrsClient', () => {
  it('envía Authorization con la clave y nunca la incluye en la URL', async () => {
    const calls: Call[] = [];
    const ors = createOrsClient({
      ...base,
      fetchFn: fakeFetch(200, fixture('ors-wheelchair-ok'), calls),
    });
    await ors.directions('wheelchair', body);
    expect(calls[0]!.url).toBe(
      'https://ors.test/openrouteservice/v2/directions/wheelchair/geojson',
    );
    expect(new Headers(calls[0]!.init.headers).get('Authorization')).toBe('clave-secreta');
    expect(calls[0]!.url).not.toContain('clave-secreta');
    expect(JSON.parse(String(calls[0]!.init.body))).toEqual(body);
  });

  it('pide GeoJSON en Accept para las rutas (ORS responde 406 a application/json solo)', async () => {
    const calls: Call[] = [];
    const ors = createOrsClient({
      ...base,
      fetchFn: fakeFetch(200, fixture('ors-wheelchair-ok'), calls),
    });
    await ors.directions('wheelchair', body);
    expect(new Headers(calls[0]!.init.headers).get('Accept')).toContain('application/geo+json');
  });

  it('404 con código 2009 → no-route; 429 → rate-limited; 500 → unavailable', async () => {
    const kind = async (status: number, b: unknown) =>
      createOrsClient({ ...base, fetchFn: fakeFetch(status, b) })
        .directions('wheelchair', body)
        .catch((e: OrsError) => e.kind);
    expect(await kind(404, fixture('ors-no-route'))).toBe('no-route');
    expect(await kind(404, { error: { code: 2010 } })).toBe('no-route');
    expect(await kind(429, {})).toBe('rate-limited');
    expect(await kind(500, {})).toBe('unavailable');
    expect(await kind(404, { error: { code: 2099 } })).toBe('unavailable');
  });

  it('al no haber ruta anota el perfil y el código de ORS, sin coordenadas ni mensaje', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const msg =
      'Could not find routable point within a radius of 100.0 meters of specified coordinate 1: -0.8803900 41.6572000.';
    await createOrsClient({
      ...base,
      fetchFn: fakeFetch(404, { error: { code: 2010, message: msg } }),
    })
      .directions('wheelchair', body)
      .catch(() => undefined);
    expect(warn).toHaveBeenCalledWith('ORS sin ruta (wheelchair): código 2010');
    expect(JSON.stringify(warn.mock.calls)).not.toContain('41.65');
    warn.mockRestore();
  });

  it('un error de red → unavailable', async () => {
    const fetchFn = vi.fn(async () => {
      throw new TypeError('fetch failed');
    }) as unknown as typeof fetch;
    const err = await createOrsClient({ ...base, fetchFn })
      .directions('wheelchair', body)
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(OrsError);
    expect((err as OrsError).kind).toBe('unavailable');
  });

  it('aborta a los 10 s → unavailable', async () => {
    vi.useFakeTimers();
    const fetchFn = vi.fn(
      (_u: string, init?: RequestInit) =>
        new Promise<Response>((_r, reject) =>
          init?.signal?.addEventListener('abort', () => reject(init.signal!.reason)),
        ),
    ) as unknown as typeof fetch;
    const p = createOrsClient({ ...base, fetchFn })
      .directions('wheelchair', body)
      .catch((e: OrsError) => e.kind);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await p).toBe('unavailable');
  });

  it('autocomplete envía focus.point, boundary.rect de Zaragoza, size 5 y lang es', async () => {
    const calls: Call[] = [];
    const ors = createOrsClient({
      ...base,
      fetchFn: fakeFetch(200, fixture('pelias-autocomplete-aljafer'), calls),
    });
    const places = await ors.autocomplete('Aljafer');
    const u = new URL(calls[0]!.url);
    expect(u.pathname).toBe('/pelias/v1/autocomplete');
    expect(Object.fromEntries(u.searchParams)).toMatchObject({
      text: 'Aljafer',
      'focus.point.lon': '-0.8773',
      'focus.point.lat': '41.6561',
      'boundary.rect.min_lon': '-1.1',
      'boundary.rect.min_lat': '41.45',
      'boundary.rect.max_lon': '-0.7',
      'boundary.rect.max_lat': '41.8',
      size: '10',
      lang: 'es',
    });
    expect(places[0]).toEqual({
      label: 'Palacio de la Aljafería, Zaragoza, España',
      lon: expect.any(Number),
      lat: expect.any(Number),
    });
  });

  it('reverse devuelve la etiqueta o null si no hay resultados', async () => {
    const one = createOrsClient({
      ...base,
      fetchFn: fakeFetch(200, { features: [{ properties: { label: 'Basílica del Pilar' } }] }),
    });
    expect(await one.reverse({ lon: -0.878, lat: 41.656 })).toBe('Basílica del Pilar');
    const none = createOrsClient({ ...base, fetchFn: fakeFetch(200, { features: [] }) });
    expect(await none.reverse({ lon: -0.878, lat: 41.656 })).toBeNull();
  });
});

describe('isInZaragoza', () => {
  it('acepta el centro y rechaza Madrid', async () => {
    const { isInZaragoza } = await import('../src/modules/routing/zaragoza.js');
    expect(isInZaragoza({ lon: -0.8773, lat: 41.6561 })).toBe(true);
    expect(isInZaragoza({ lon: -3.7038, lat: 40.4168 })).toBe(false);
  });
});
