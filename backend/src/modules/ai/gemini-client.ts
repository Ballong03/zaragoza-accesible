import { AiUnavailableError } from './ai-provider.js';

export interface GeminiClient {
  /** Respuesta JSON que cumple `schema` (salida estructurada). */
  json<T>(req: { system: string; user: string; schema: object }): Promise<T>;
  text(req: { system: string; user: string }): Promise<string>;
}

/** Estados en los que tiene sentido probar con otro modelo: cuota, saturación o caída. */
const RETRY_WITH_NEXT_MODEL = new Set([429, 500, 502, 503, 504]);

/**
 * Cliente mínimo de Gemini por su API compatible con OpenAI (la clave va como Bearer).
 * Nunca lanza otra cosa que AiUnavailableError: quien lo use solo tiene que distinguir «hay IA» o «no hay».
 */
export function createGeminiClient({
  apiKey,
  models,
  baseUrl = 'https://generativelanguage.googleapis.com',
  fetchFn = fetch,
  timeoutMs = 15_000,
}: {
  apiKey: string;
  models: string[];
  baseUrl?: string;
  fetchFn?: typeof fetch;
  timeoutMs?: number;
}): GeminiClient {
  const url = `${baseUrl.replace(/\/+$/, '')}/v1beta/openai/chat/completions`;

  async function complete(system: string, user: string, schema?: object): Promise<string> {
    let lastError: unknown;
    for (const model of models) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const res = await fetchFn(url, {
          method: 'POST',
          signal: controller.signal,
          headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model,
            temperature: 0.2,
            messages: [
              { role: 'system', content: system },
              { role: 'user', content: user },
            ],
            ...(schema && {
              response_format: { type: 'json_schema', json_schema: { name: 'respuesta', schema } },
            }),
          }),
        });
        if (!res.ok) {
          lastError = new AiUnavailableError(`Gemini respondió ${res.status} (${model})`);
          if (RETRY_WITH_NEXT_MODEL.has(res.status)) continue;
          throw lastError;
        }
        const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
        const content = data.choices?.[0]?.message?.content;
        if (typeof content !== 'string' || !content.trim()) {
          throw new AiUnavailableError(`Gemini no devolvió texto (${model})`);
        }
        return content.trim();
      } catch (err) {
        if (err instanceof AiUnavailableError) throw err;
        // Timeout o error de red: se prueba el siguiente modelo.
        lastError = err;
      } finally {
        clearTimeout(timer);
      }
    }
    throw lastError instanceof AiUnavailableError
      ? lastError
      : new AiUnavailableError(
          `Gemini no responde: ${(lastError as Error)?.message ?? 'sin modelos'}`,
        );
  }

  return {
    async json<T>({ system, user, schema }: { system: string; user: string; schema: object }) {
      const text = await complete(system, user, schema);
      try {
        return JSON.parse(text) as T;
      } catch {
        throw new AiUnavailableError('Gemini devolvió un JSON inválido');
      }
    },
    text: ({ system, user }) => complete(system, user),
  };
}
