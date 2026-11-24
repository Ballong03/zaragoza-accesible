import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { LocalPhotoStorage, SupabasePhotoStorage } from '../src/modules/reports/photo-storage.js';

describe('LocalPhotoStorage', () => {
  it('guarda, lee y borra; read de algo inexistente → null', async () => {
    const store = new LocalPhotoStorage(
      path.join(mkdtempSync(path.join(tmpdir(), 'za-')), 'fotos'),
    );
    const p = await store.save(Buffer.from('abc'));
    expect(p).toMatch(/^reports\/[0-9a-f-]{36}\.webp$/);
    expect((await store.read(p))?.toString()).toBe('abc');
    await store.remove(p);
    expect(await store.read(p)).toBeNull();
    expect(await store.read('reports/no-existe.webp')).toBeNull();
  });

  it('no permite salir de la carpeta con ../', async () => {
    const store = new LocalPhotoStorage(mkdtempSync(path.join(tmpdir(), 'za-')));
    expect(await store.read('../../etc/passwd')).toBeNull();
  });
});

describe('SupabasePhotoStorage', () => {
  function fake(status = 200, body: BodyInit = '{}') {
    const calls: { url: string; init: RequestInit }[] = [];
    const fetchFn = vi.fn(async (url: string | URL, init?: RequestInit) => {
      calls.push({ url: String(url), init: init ?? {} });
      return new Response(body, { status });
    }) as unknown as typeof fetch;
    return {
      calls,
      store: new SupabasePhotoStorage({
        url: 'https://x.supabase.co',
        serviceRoleKey: 'srk',
        fetchFn,
      }),
    };
  }

  it('envía las URLs y cabeceras correctas', async () => {
    const { calls, store } = fake();
    const p = await store.save(Buffer.from('img'));
    await store.read(p);
    await store.remove(p);
    expect(calls.map((c) => [c.init.method ?? 'GET', c.url])).toEqual([
      ['POST', `https://x.supabase.co/storage/v1/object/report-photos/${p}`],
      ['GET', `https://x.supabase.co/storage/v1/object/report-photos/${p}`],
      ['DELETE', 'https://x.supabase.co/storage/v1/object/report-photos'],
    ]);
    const h = new Headers(calls[0]!.init.headers);
    expect(h.get('Authorization')).toBe('Bearer srk');
    expect(h.get('apikey')).toBe('srk');
    expect(h.get('Content-Type')).toBe('image/webp');
    expect(JSON.parse(String(calls[2]!.init.body))).toEqual({ prefixes: [p] });
  });

  it('read devuelve null con 404 (o 400 "not found" de Supabase) y lanza con 500', async () => {
    expect(
      await fake(404).store.read('reports/00000000-0000-4000-8000-000000000000.webp'),
    ).toBeNull();
    expect(
      await fake(400, JSON.stringify({ statusCode: '404', error: 'not_found' })).store.read(
        'reports/00000000-0000-4000-8000-000000000000.webp',
      ),
    ).toBeNull();
    await expect(
      fake(500).store.read('reports/00000000-0000-4000-8000-000000000000.webp'),
    ).rejects.toThrow();
  });
});
