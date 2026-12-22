/** La IA no está disponible: sin clave, cuota agotada, servicio saturado, timeout o respuesta inválida. */
export class AiUnavailableError extends Error {
  constructor(message = 'La IA no está disponible') {
    super(message);
    this.name = 'AiUnavailableError';
  }
}

/** Lo que se envía a la IA para analizar un aviso. Solo texto: nunca datos del autor ni fotos. */
export interface ReportAnalysisInput {
  description: string;
  typeSlug: string;
  types: { slug: string; name: string }[];
  candidates: { id: string; typeName: string; description: string; distanceM: number }[];
}

/** Respuesta de la IA sin validar. */
export interface RawReportAnalysis {
  suggestedType: string | null;
  summary: string;
  duplicates: string[];
  suspicious: { flag: boolean; reasons: string[] };
}

export interface ChatTurn {
  role: 'user' | 'assistant';
  text: string;
}

export interface ParseInput {
  message: string;
  history: ChatTurn[];
  profiles: { slug: string; name: string }[];
}

export type Preference = 'evitar_pendientes' | 'evitar_bordillos';

export type ParsedRequest =
  | {
      kind: 'route';
      origin: string | null;
      destination: string | null;
      profile: string | null;
      preferences: Preference[];
    }
  | { kind: 'places'; layer: PlaceLayer; near: string | null }
  | { kind: 'question'; text: string };

/** Capas del Ayuntamiento por las que se puede preguntar al asistente. */
export type PlaceLayer = 'aseos' | 'aparcamiento-pmr';
export const PLACE_LAYERS: PlaceLayer[] = ['aseos', 'aparcamiento-pmr'];

export interface ExplainInput {
  profileName: string;
  distanceM: number;
  durationS: number;
  steps: { instruction: string; distanceM: number }[];
  /** Es la ruta alternativa (no cumple todo el perfil). Sus problemas y los avisos cercanos los muestra la web aparte. */
  fallback: boolean;
}

/** Proveedor de IA intercambiable. Toda función lanza AiUnavailableError si la IA no está disponible. */
export interface AiProvider {
  analyzeReport(input: ReportAnalysisInput): Promise<RawReportAnalysis>;
  parseRouteRequest(input: ParseInput): Promise<ParsedRequest>;
  explainRoute(input: ExplainInput): Promise<string>;
}
