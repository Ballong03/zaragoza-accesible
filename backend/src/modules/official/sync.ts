import { and, count, eq } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import { officialFeatures, officialLayers } from '../../db/schema.js';
import { visibleFeatures } from './visibility.js';
import {
  LAYER_SLUGS,
  SOURCES,
  SourceError,
  type LayerSlug,
  type NormalizedFeature,
  type Source,
} from './sources.js';

export interface SyncResult {
  slug: LayerSlug;
  ok: boolean;
  count: number;
  discarded: number;
  error?: string;
}

const EMPTY = 'La fuente no devolvió ningún elemento válido.';
const SHRUNK = (n: number, m: number) =>
  `La fuente devolvió ${n} elementos y la copia anterior tenía ${m}; se conserva la anterior.`;
const INSERT_CHUNK = 500;

/**
 * Copia una capa del Ayuntamiento. Solo sustituye los datos si la respuesta es buena:
 * ante un fallo, una respuesta vacía o una que trae menos de la mitad que la copia anterior,
 * conserva los datos y apunta el error.
 */
export async function syncLayer(
  db: Db,
  source: Source,
  fetchFn: typeof fetch = fetch,
): Promise<SyncResult> {
  const slug = source.slug;
  const fail = async (error: string, discarded = 0): Promise<SyncResult> => {
    await db
      .update(officialLayers)
      .set({ lastError: error, lastErrorAt: new Date() })
      .where(eq(officialLayers.slug, slug));
    return { slug, ok: false, count: 0, discarded, error };
  };

  let fetched: NormalizedFeature[];
  try {
    fetched = await source.fetchAll(fetchFn);
  } catch (err) {
    return fail(err instanceof SourceError ? err.message : 'La fuente devolvió datos no válidos.');
  }

  const seen = new Set<string>();
  const features = fetched.filter((f) => !seen.has(f.sourceId) && seen.add(f.sourceId));
  const discarded = fetched.length - features.length;
  if (features.length === 0) return fail(EMPTY, discarded);

  const [{ n: previous } = { n: 0 }] = await db
    .select({ n: count() })
    .from(officialFeatures)
    .where(and(eq(officialFeatures.layerSlug, slug), visibleFeatures(slug)));
  // Se compara con lo que se ve hoy (sin obras ya terminadas): si no, la capa podría quedarse congelada.
  if (features.length * 2 < previous) return fail(SHRUNK(features.length, previous), discarded);

  const updated = features
    .map((f) => f.sourceUpdatedAt)
    .filter((d): d is string => !!d && !Number.isNaN(new Date(d).getTime()))
    .sort()
    .at(-1);
  try {
    await db.transaction(async (tx) => {
      await tx.delete(officialFeatures).where(eq(officialFeatures.layerSlug, slug));
      for (let i = 0; i < features.length; i += INSERT_CHUNK) {
        await tx.insert(officialFeatures).values(
          features.slice(i, i + INSERT_CHUNK).map((f) => ({
            layerSlug: slug,
            sourceId: f.sourceId,
            location: { x: f.lon, y: f.lat },
            line: f.line,
            title: f.title,
            address: f.address,
            properties: f.properties,
          })),
        );
      }
      await tx
        .update(officialLayers)
        .set({
          syncedAt: new Date(),
          sourceUpdatedAt: updated ? new Date(updated) : null,
          lastError: null,
          lastErrorAt: null,
        })
        .where(eq(officialLayers.slug, slug));
    });
  } catch (err) {
    // La transacción se deshace: se conservan los datos anteriores y queda el motivo.
    return fail(
      `No se pudieron guardar los datos: ${(err as Error).message.slice(0, 200)}`,
      discarded,
    );
  }
  return { slug, ok: true, count: features.length, discarded };
}

/** Sincroniza las tres capas una tras otra; un fallo en una no impide las demás. */
export async function syncAll(
  db: Db,
  fetchFn: typeof fetch = fetch,
  sources: Record<LayerSlug, Source> = SOURCES,
): Promise<SyncResult[]> {
  const results: SyncResult[] = [];
  for (const slug of LAYER_SLUGS) results.push(await syncLayer(db, sources[slug], fetchFn));
  return results;
}
