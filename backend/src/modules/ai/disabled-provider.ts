import { AiUnavailableError, type AiProvider } from './ai-provider.js';

/** Sin clave de Gemini: la IA no está disponible y el resto de la app funciona igual. */
export function createDisabledProvider(): AiProvider {
  const off = async (): Promise<never> => {
    throw new AiUnavailableError('IA desactivada: falta GEMINI_API_KEY');
  };
  return { analyzeReport: off, parseRouteRequest: off, explainRoute: off };
}
