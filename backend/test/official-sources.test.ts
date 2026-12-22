import { describe, expect, it, vi } from 'vitest';
import { plainText } from '../src/modules/official/plain-text.js';
import { SOURCES, SourceError } from '../src/modules/official/sources.js';
import { fixture } from './helpers/fixtures.js';

const TODAY = '2026-11-25';
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const serve = (body: unknown) =>
  vi.fn(async () => json(body)) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
const urls = (f: ReturnType<typeof vi.fn>) => f.mock.calls.map((c) => String(c[0]));

describe('plainText', () => {
  it('plainText quita etiquetas, decodifica entidades y colapsa espacios', () => {
    expect(
      plainText('<p>Lunes&nbsp;a&nbsp;viernes</p><script>x</script> &amp; festivos&#33;'),
    ).toBe('Lunes a viernes x & festivos!');
    expect(plainText('Direcci&oacute;n: &lt;Coso&gt; &quot;12&quot; &#x41;')).toBe(
      'Dirección: <Coso> "12" A',
    );
    expect(plainText(null)).toBe('');
    expect(plainText('  <br/>\n ')).toBe('');
  });

  it('plainText elimina el carácter nulo y los códigos fuera de rango sin lanzar', () => {
    expect(plainText('a&#0;b&#99999999;c&#x110000;d\u0000e')).toBe('abcde');
  });
});

describe('SOURCES', () => {
  it('obras: normaliza campos, guarda el tramo como line y descarta las terminadas y las que no tienen coordenadas', async () => {
    const out = await SOURCES.obras.fetchAll(serve(fixture('zgz-obras')), { today: TODAY });
    expect(out.map((f) => f.sourceId)).toEqual(['25688', '28004', '28052']);
    const first = out[0]!;
    expect(first).toMatchObject({
      title: 'Doctor Blanco Cordero',
      address: 'Doctor Blanco Cordero, 11',
      lon: expect.closeTo(-0.868, 3),
      lat: expect.closeTo(41.6522, 3),
    });
    expect(first.properties).toMatchObject({
      tipo: 'Cortes de Tráfico',
      inicio: '2025-07-09',
      fin: '2027-02-26',
    });
    expect(String(first.properties['observaciones']).length).toBeLessThanOrEqual(400);
    expect(first.line?.type).toBe('LineString');
    expect(first.line?.coordinates.length).toBeGreaterThan(1);
    expect(out[2]!.line).toBeNull();
    expect(first.sourceUpdatedAt).toBe('2026-11-19T08:25:43');
  });

  it('aparcamiento: pagina con rows=500&start hasta totalCount', async () => {
    const page = (start: number) => ({
      totalCount: 1236,
      start,
      rows: 500,
      result: [
        {
          id: 1000 + start,
          geometry: { type: 'Point', coordinates: [-0.88, 41.65] },
          calle_1: 'COSO',
          num_calle1: '1',
          plazas: 2,
          horario: 'permanente',
          tipo_reserva: 'R14 Plaza Movilidad Reducida',
        },
      ],
    });
    const fetchFn = vi.fn(async (u: string) =>
      json(page(Number(new URL(u).searchParams.get('start')))),
    ) as unknown as typeof fetch;
    const out = await SOURCES['aparcamiento-pmr'].fetchAll(fetchFn, { today: TODAY });
    const starts = urls(fetchFn as unknown as ReturnType<typeof vi.fn>).map((u) =>
      new URL(u).searchParams.get('start'),
    );
    expect(starts).toEqual(['0', '500', '1000']);
    for (const u of urls(fetchFn as unknown as ReturnType<typeof vi.fn>))
      expect(new URL(u).searchParams.get('rows')).toBe('500');
    expect(out).toHaveLength(3);
    expect(out[0]).toMatchObject({
      title: 'Plaza PMR · Coso, 1',
      address: 'Coso, 1',
      properties: { plazas: 2, horario: 'permanente', tipoReserva: 'R14 Plaza Movilidad Reducida' },
    });
  });

  it('aparcamiento: con el fixture real descarta el punto fuera de Zaragoza', async () => {
    const out = await SOURCES['aparcamiento-pmr'].fetchAll(serve(fixture('zgz-pmr')), {
      today: TODAY,
    });
    expect(out.map((f) => f.sourceId)).toEqual(['45425', '45427', '45428']);
  });

  it('aseos: lee la lista equipamiento y limpia horario y accesibilidad', async () => {
    const out = await SOURCES.aseos.fetchAll(serve(fixture('zgz-aseos')), { today: TODAY });
    expect(out).toHaveLength(3);
    const pilar = out.find((f) => f.sourceId === '5026')!;
    expect(pilar.title).toBe('Ayuntamiento de Zaragoza. Plaza del Pilar');
    expect(pilar.address).toBe('Plaza del Pilar, 18');
    for (const v of Object.values(pilar.properties)) expect(String(v)).not.toMatch(/<[a-z/]/i);
    expect(String(pilar.properties['horario'])).toContain(
      'Oficina de Relaciones con la Ciudadanía',
    );
    expect(pilar.sourceUpdatedAt).toBe('2024-02-28T09:50:40');
  });

  it('todas las URLs piden srsname=wgs84', async () => {
    for (const [slug, body] of [
      ['obras', 'zgz-obras'],
      ['aparcamiento-pmr', 'zgz-pmr'],
      ['aseos', 'zgz-aseos'],
    ] as const) {
      const f = serve(fixture(body));
      await SOURCES[slug].fetchAll(f, { today: TODAY });
      for (const u of urls(f)) expect(new URL(u).searchParams.get('srsname')).toBe('wgs84');
    }
  });

  it('descarta puntos fuera de Zaragoza', async () => {
    const body = {
      totalCount: 1,
      result: [
        {
          id: 1,
          title: 'Madrid',
          calle: 'Gran Vía',
          fin: '2027-01-01T00:00:00',
          geometry: { type: 'Point', coordinates: [-3.7, 40.4] },
          tipo: { title: 'Obras' },
        },
      ],
    };
    expect(await SOURCES.obras.fetchAll(serve(body), { today: TODAY })).toEqual([]);
  });

  it('HTTP 500, JSON inválido o red caída → SourceError', async () => {
    await expect(
      SOURCES.obras.fetchAll(vi.fn(async () => json({}, 500)) as unknown as typeof fetch),
    ).rejects.toThrow(/HTTP 500/);
    await expect(
      SOURCES.aseos.fetchAll(
        vi.fn(async () => new Response('<html>', { status: 200 })) as unknown as typeof fetch,
      ),
    ).rejects.toBeInstanceOf(SourceError);
    await expect(
      SOURCES['aparcamiento-pmr'].fetchAll(
        vi.fn(async () => {
          throw new TypeError('fetch failed');
        }) as unknown as typeof fetch,
      ),
    ).rejects.toBeInstanceOf(SourceError);
  });
});
