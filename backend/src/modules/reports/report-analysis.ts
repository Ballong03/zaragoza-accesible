import { and, eq, gte, inArray, ne, sql } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import { geog } from '../../db/geo.js';
import { reports, reportTypes, users } from '../../db/schema.js';
import type { AiProvider, RawReportAnalysis } from '../ai/ai-provider.js';

/** Lo que se guarda en reports.ai_analysis. */
export interface StoredAnalysis {
  suggestedType: string | null;
  summary: string | null;
  duplicates: string[];
  suspicious: { flag: boolean; reasons: string[] };
}

const DUPLICATE_RADIUS_M = 50;
const BURST_WINDOW_MIN = 60;
const BURST_COUNT = 3;
const REJECTED_COUNT = 3;
const SUMMARY_MAX = 120;
const REASON_MAX = 160;
const AI_REASONS_MAX = 3;
const BURST_REASON = 'Muchos avisos de la misma persona en poco tiempo';
const rejectedReason = (n: number) => `Esta persona tiene ${n} avisos rechazados`;

/**
 * Analiza un aviso y guarda las sugerencias (§7.7). Solo escribe las columnas ai_*:
 * nunca cambia el estado, el tipo ni la descripción. Devuelve 'hecho' o 'error' (IA no disponible),
 * o undefined si el aviso ya no existe.
 */
export async function analyzeReport(
  deps: { db: Db; ai: AiProvider },
  reportId: string,
): Promise<'hecho' | 'error' | undefined> {
  const { db } = deps;
  const [report] = await db
    .select({
      id: reports.id,
      userId: reports.userId,
      description: reports.description,
      typeId: reports.typeId,
      typeSlug: reportTypes.slug,
    })
    .from(reports)
    .innerJoin(reportTypes, eq(reportTypes.id, reports.typeId))
    .where(eq(reports.id, reportId));
  if (!report) return undefined;

  const self = db
    .$with('self')
    .as(db.select({ location: reports.location }).from(reports).where(eq(reports.id, reportId)));
  const distance = sql<number>`round(ST_Distance(${geog(reports.location)}, (SELECT ST_SetSRID(location, 4326)::geography FROM ${self})))::int`;
  const candidates = await db
    .with(self)
    .select({
      id: reports.id,
      typeName: reportTypes.name,
      description: reports.description,
      distanceM: distance,
    })
    .from(reports)
    .innerJoin(reportTypes, eq(reportTypes.id, reports.typeId))
    .where(
      and(
        ne(reports.id, reportId),
        inArray(reports.status, ['pendiente', 'aceptado']),
        sql`ST_DWithin(${geog(reports.location)}, (SELECT ST_SetSRID(location, 4326)::geography FROM ${self}), ${DUPLICATE_RADIUS_M})`,
      ),
    )
    .orderBy(distance);

  const sqlReasons = await suspicionReasons(db, report.userId);
  const activeTypes = await db
    .select({ slug: reportTypes.slug, name: reportTypes.name })
    .from(reportTypes)
    .where(eq(reportTypes.active, true));

  let analysis: StoredAnalysis;
  let status: 'hecho' | 'error';
  try {
    const raw = await deps.ai.analyzeReport({
      description: report.description,
      typeSlug: report.typeSlug,
      types: activeTypes,
      candidates,
    });
    analysis = validate(raw, {
      currentType: report.typeSlug,
      activeSlugs: new Set(activeTypes.map((t) => t.slug)),
      candidateIds: new Set(candidates.map((c) => c.id)),
      sqlReasons,
    });
    status = 'hecho';
  } catch {
    analysis = {
      suggestedType: null,
      summary: null,
      duplicates: [],
      suspicious: { flag: sqlReasons.length > 0, reasons: sqlReasons },
    };
    status = 'error';
  }

  await db
    .update(reports)
    .set({ aiStatus: status, aiAnalysis: analysis, aiAnalyzedAt: new Date() })
    .where(eq(reports.id, reportId));
  return status;
}

/** Lanza el análisis sin esperar. Nunca lanza: si algo falla, deja el aviso marcado con error. */
export function analyzeReportInBackground(
  deps: { db: Db; ai: AiProvider },
  reportId: string,
): void {
  analyzeReport(deps, reportId).catch(async (err) => {
    console.error(`Análisis de IA del aviso ${reportId} fallido: ${(err as Error).message}`);
    try {
      await deps.db.update(reports).set({ aiStatus: 'error' }).where(eq(reports.id, reportId));
    } catch {
      /* el aviso puede no existir o la BD no estar disponible: se queda sin análisis */
    }
  });
}

/** Reglas sin IA: ráfaga de avisos del mismo autor y autor con muchos rechazados. */
async function suspicionReasons(db: Db, userId: string | null): Promise<string[]> {
  if (!userId) return [];
  const reasons: string[] = [];
  const since = new Date(Date.now() - BURST_WINDOW_MIN * 60 * 1000);
  const [{ n } = { n: 0 }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(reports)
    .where(and(eq(reports.userId, userId), gte(reports.createdAt, since)));
  if (n >= BURST_COUNT) reasons.push(BURST_REASON);
  const author = await db.query.users.findFirst({
    where: eq(users.id, userId),
    columns: { rejectedReports: true },
  });
  if (author && author.rejectedReports >= REJECTED_COUNT)
    reasons.push(rejectedReason(author.rejectedReports));
  return reasons;
}

/** Nada de lo que dice la IA se usa sin comprobarlo contra nuestros datos. */
function validate(
  raw: RawReportAnalysis,
  ctx: {
    currentType: string;
    activeSlugs: Set<string>;
    candidateIds: Set<string>;
    sqlReasons: string[];
  },
): StoredAnalysis {
  const suggested =
    typeof raw?.suggestedType === 'string' &&
    raw.suggestedType !== ctx.currentType &&
    ctx.activeSlugs.has(raw.suggestedType)
      ? raw.suggestedType
      : null;
  const summary =
    typeof raw?.summary === 'string' ? raw.summary.trim().slice(0, SUMMARY_MAX) : null;
  const duplicates = Array.isArray(raw?.duplicates)
    ? [
        ...new Set(
          raw.duplicates.filter((id) => typeof id === 'string' && ctx.candidateIds.has(id)),
        ),
      ]
    : [];
  const aiReasons = Array.isArray(raw?.suspicious?.reasons)
    ? raw.suspicious.reasons
        .filter((r): r is string => typeof r === 'string' && r.trim().length > 0)
        .slice(0, AI_REASONS_MAX)
        .map((r) => r.trim().slice(0, REASON_MAX))
    : [];
  const aiFlag = raw?.suspicious?.flag === true;
  const reasons = [...ctx.sqlReasons, ...(aiFlag ? aiReasons : [])];
  return {
    suggestedType: suggested,
    summary: summary || null,
    duplicates,
    suspicious: { flag: aiFlag || ctx.sqlReasons.length > 0, reasons },
  };
}
