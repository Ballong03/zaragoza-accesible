import {
  AiUnavailableError,
  type AiProvider,
  type ParsedRequest,
  type RawReportAnalysis,
} from '../../src/modules/ai/ai-provider.js';

export type FakeAi = AiProvider & { calls: { op: string; input: unknown }[] };

const DEFAULT_ANALYSIS: RawReportAnalysis = {
  suggestedType: null,
  summary: 'Resumen de prueba',
  duplicates: [],
  suspicious: { flag: false, reasons: [] },
};

/** IA simulada: devuelve lo indicado (o lanza si es un Error) y guarda cada llamada. */
export function fakeAi(
  o: Partial<{
    analysis: RawReportAnalysis | Error;
    parsed: ParsedRequest | Error;
    explanation: string | Error;
  }> = {},
): FakeAi {
  const calls: FakeAi['calls'] = [];
  const answer = async <T>(
    op: string,
    input: unknown,
    value: T | Error | undefined,
    fallback: T,
  ) => {
    calls.push({ op, input });
    if (value instanceof Error) throw value;
    return value ?? fallback;
  };
  return {
    calls,
    analyzeReport: (input) => answer('analyzeReport', input, o.analysis, DEFAULT_ANALYSIS),
    parseRouteRequest: (input) =>
      answer('parseRouteRequest', input, o.parsed, {
        kind: 'question',
        text: '¿A dónde quieres ir?',
      } as ParsedRequest),
    explainRoute: (input) => answer('explainRoute', input, o.explanation, 'Explicación de prueba'),
  };
}

export const unavailable = () => new AiUnavailableError('simulada');
