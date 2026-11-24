import { describe, expect, it, vi } from 'vitest';
import { AiUnavailableError } from '../src/modules/ai/ai-provider.js';
import { createGeminiClient } from '../src/modules/ai/gemini-client.js';

const ok = (content: string) =>
  new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });
const status = (code: number) =>
  new Response(JSON.stringify({ error: { code } }), { status: code });

function client(fetchFn: typeof fetch, models = ['m1'], timeoutMs = 1000) {
  return createGeminiClient({
    apiKey: 'clave',
    models,
    baseUrl: 'https://g.test',
    fetchFn,
    timeoutMs,
  });
}

describe('GeminiClient', () => {
  it('json() envía la clave como Bearer, el modelo y el schema, y parsea el contenido', async () => {
    const fetchFn = vi.fn(async () => ok('{"a":1}'));
    const out = await client(fetchFn as unknown as typeof fetch).json<{ a: number }>({
      system: 'S',
      user: 'U',
      schema: { type: 'object', properties: { a: { type: 'number' } } },
    });
    expect(out).toEqual({ a: 1 });
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://g.test/v1beta/openai/chat/completions');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer clave');
    const body = JSON.parse(String(init.body));
    expect(body.model).toBe('m1');
    expect(body.temperature).toBe(0.2);
    expect(body.messages).toEqual([
      { role: 'system', content: 'S' },
      { role: 'user', content: 'U' },
    ]);
    expect(body.response_format.type).toBe('json_schema');
    expect(body.response_format.json_schema.schema).toEqual({
      type: 'object',
      properties: { a: { type: 'number' } },
    });
  });

  it('text() devuelve el texto del primer candidato sin response_format', async () => {
    const fetchFn = vi.fn(async () => ok('  Hola  '));
    expect(await client(fetchFn as unknown as typeof fetch).text({ system: 'S', user: 'U' })).toBe(
      'Hola',
    );
    const body = JSON.parse(
      String((fetchFn.mock.calls[0] as unknown as [string, RequestInit])[1].body),
    );
    expect(body.response_format).toBeUndefined();
  });

  it('429 → AiUnavailableError', async () => {
    await expect(
      client(async () => status(429)).text({ system: 'S', user: 'U' }),
    ).rejects.toBeInstanceOf(AiUnavailableError);
  });

  it('500 → AiUnavailableError', async () => {
    await expect(
      client(async () => status(500)).text({ system: 'S', user: 'U' }),
    ).rejects.toBeInstanceOf(AiUnavailableError);
  });

  it('JSON inválido → AiUnavailableError', async () => {
    await expect(
      client(async () => ok('no es json')).json({ system: 'S', user: 'U', schema: {} }),
    ).rejects.toBeInstanceOf(AiUnavailableError);
  });

  it('sin candidatos (bloqueo de seguridad) → AiUnavailableError', async () => {
    await expect(
      client(async () => new Response(JSON.stringify({ choices: [] }), { status: 200 })).text({
        system: 'S',
        user: 'U',
      }),
    ).rejects.toBeInstanceOf(AiUnavailableError);
  });

  it('pasado timeoutMs aborta y lanza AiUnavailableError', async () => {
    const hang: typeof fetch = (_u, init) =>
      new Promise((_, reject) =>
        init?.signal?.addEventListener('abort', () =>
          reject(new DOMException('abort', 'AbortError')),
        ),
      );
    await expect(client(hang, ['m1'], 20).text({ system: 'S', user: 'U' })).rejects.toBeInstanceOf(
      AiUnavailableError,
    );
  });

  it('si el primer modelo da 503 prueba el siguiente', async () => {
    const fetchFn = vi.fn(async (_u: string, init: RequestInit) =>
      JSON.parse(String(init.body)).model === 'm1' ? status(503) : ok('respuesta'),
    );
    expect(
      await client(fetchFn as unknown as typeof fetch, ['m1', 'm2']).text({
        system: 'S',
        user: 'U',
      }),
    ).toBe('respuesta');
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it('un 400 no prueba otros modelos (error de la petición)', async () => {
    const fetchFn = vi.fn(async () => status(400));
    await expect(
      client(fetchFn as unknown as typeof fetch, ['m1', 'm2']).text({ system: 'S', user: 'U' }),
    ).rejects.toBeInstanceOf(AiUnavailableError);
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });
});
