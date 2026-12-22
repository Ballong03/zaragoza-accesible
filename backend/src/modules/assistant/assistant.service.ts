import { and, eq, sql } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import {
  mobilityProfiles,
  officialFeatures,
  userMobility,
  type MobilityOverrides,
} from '../../db/schema.js';
import { HttpError } from '../../middleware/error-handler.js';
import {
  AiUnavailableError,
  type AiProvider,
  type ChatTurn,
  type PlaceLayer,
  type Preference,
} from '../ai/ai-provider.js';
import { listActiveProfiles } from '../profiles/profiles.routes.js';
import { shortLabel, type LonLat } from '../routing/zaragoza.js';
import type { OrsClient, Place } from '../routing/ors-client.js';
import type { RouteResult } from '../routing/route-analysis.js';
import { computeRoute, orsToHttpError } from '../routing/routing.service.js';

export interface NearbyPlace {
  title: string;
  address: string | null;
  lon: number;
  lat: number;
  distanceM: number;
  /** Horario y accesibilidad (aseos) o número de plazas (PMR), en texto corto. */
  details: string | null;
}

export type AssistantReply =
  | { kind: 'question'; text: string }
  | { kind: 'places'; layer: PlaceLayer; layerName: string; near: Place; places: NearbyPlace[] }
  | {
      kind: 'route';
      from: Place;
      to: Place;
      profile: string;
      overrides: MobilityOverrides;
      route: RouteResult;
      explanation: string | null;
    };

export const ASSISTANT_UNAVAILABLE =
  'El asistente no está disponible ahora. Cierra esta ventana y busca la ruta con el formulario «¿A dónde vas?».';
const ASK_ORIGIN = '¿Desde dónde sales? Escribe una dirección o pulsa "Usar mi ubicación".';
const ASK_DESTINATION = '¿A dónde quieres ir?';
const ASK_NEAR = '¿Cerca de dónde? Escribe un sitio de Zaragoza o pulsa "Usar mi ubicación".';
const LAYER_NAMES: Record<PlaceLayer, string> = {
  aseos: 'aseos públicos',
  'aparcamiento-pmr': 'plazas de aparcamiento PMR',
};
/** Lugares más cercanos que se devuelven, y hasta qué distancia. */
const PLACES_MAX = 3;
const PLACES_RADIUS_M = 2000;
const notFound = (text: string) =>
  `No encuentro "${text}" en Zaragoza. ¿Puedes darme otra referencia?`;
const EXPLANATION_MAX = 1200;
/** «mi ubicación», «aquí», «aquí cerca», «donde estoy ahora», «mi posición», «cerca de mí»… */
const MY_LOCATION =
  /^(mi (ubicaci[oó]n|posici[oó]n)|donde estoy( ahora)?|aqu[ií]( cerca| mismo)?|cerca de m[ií]|por aqu[ií])$/i;

/** Límites de las preferencias dichas al asistente (solo perfiles de silla de ruedas). */
const PREFERENCE_LIMITS: Record<Preference, (o: Required<MobilityOverrides>) => MobilityOverrides> =
  {
    evitar_pendientes: (o) => ({ maxInclinePct: Math.min(o.maxInclinePct, 4) }),
    evitar_bordillos: (o) => ({ maxKerbM: Math.min(o.maxKerbM, 0.02) }),
  };

/**
 * Asistente de rutas (§7.2): la IA interpreta y explica; los lugares salen del geocodificador
 * y la ruta de ORS, exactamente como en el buscador. La IA nunca genera geometría.
 */
export async function runAssistant(
  deps: { db: Db; ors: OrsClient; ai: AiProvider },
  req: {
    message: string;
    history: ChatTurn[];
    here?: LonLat;
    profileSlug?: string;
    userId?: string;
  },
): Promise<AssistantReply> {
  const profiles = await listActiveProfiles(deps.db);
  let parsed;
  try {
    parsed = await deps.ai.parseRouteRequest({
      message: req.message,
      history: req.history,
      profiles: profiles.map((p) => ({ slug: p.slug, name: p.name })),
    });
  } catch (err) {
    if (err instanceof AiUnavailableError) throw new HttpError(503, ASSISTANT_UNAVAILABLE);
    throw err;
  }
  if (parsed.kind === 'question')
    return { kind: 'question', text: String(parsed.text).slice(0, 500) };
  if (parsed.kind === 'places') {
    const near = parsed.near?.trim() || null;
    let at: Place;
    if (!near || MY_LOCATION.test(near)) {
      if (!req.here) return { kind: 'question', text: ASK_NEAR };
      at = { label: 'tu ubicación', ...req.here };
    } else {
      const found = await geocode(deps.ors, near);
      if (!found) return { kind: 'question', text: notFound(near) };
      at = found;
    }
    return {
      kind: 'places',
      layer: parsed.layer,
      layerName: LAYER_NAMES[parsed.layer],
      near: at,
      places: await nearestPlaces(deps.db, parsed.layer, at),
    };
  }

  const origin = parsed.origin?.trim() || null;
  const destination = parsed.destination?.trim() || null;
  if (!destination) return { kind: 'question', text: ASK_DESTINATION };

  let from: Place;
  if (!origin || MY_LOCATION.test(origin)) {
    if (!req.here) return { kind: 'question', text: ASK_ORIGIN };
    from = { label: 'Mi ubicación', ...req.here };
  } else {
    const found = await geocode(deps.ors, origin);
    if (!found) return { kind: 'question', text: notFound(origin) };
    from = found;
  }
  const to = await geocode(deps.ors, destination);
  if (!to) return { kind: 'question', text: notFound(destination) };

  const isActive = (slug: string | null | undefined) =>
    !!slug && profiles.some((p) => p.slug === slug);
  const profileSlug = isActive(parsed.profile)
    ? parsed.profile!
    : isActive(req.profileSlug)
      ? req.profileSlug!
      : profiles[0]!.slug;
  const profile = profiles.find((p) => p.slug === profileSlug)!;

  let overrides: MobilityOverrides = req.userId
    ? await savedOverrides(deps.db, req.userId, profileSlug)
    : {};
  if (profile.settings.orsProfile === 'wheelchair') {
    const effective = {
      maxInclinePct: overrides.maxInclinePct ?? profile.settings.maxInclinePct ?? 6,
      maxKerbM: overrides.maxKerbM ?? profile.settings.maxKerbM ?? 0.03,
    };
    for (const pref of new Set(Array.isArray(parsed.preferences) ? parsed.preferences : [])) {
      const apply = PREFERENCE_LIMITS[pref];
      if (apply) overrides = { ...overrides, ...apply(effective) };
    }
  }

  const route = await computeRoute(deps, { from, to, profileSlug, overrides });

  let explanation: string | null = null;
  try {
    const text = await deps.ai.explainRoute({
      profileName: profile.name,
      distanceM: route.distanceM,
      durationS: route.durationS,
      steps: route.steps.map((s) => ({ instruction: s.instruction, distanceM: s.distanceM })),
      fallback: route.status === 'fallback',
    });
    explanation = text.trim().slice(0, EXPLANATION_MAX) || null;
  } catch {
    // Sin explicación la ruta sirve igual: la web muestra los pasos.
  }

  return { kind: 'route', from, to, profile: profileSlug, overrides, route, explanation };
}

async function geocode(ors: OrsClient, text: string): Promise<Place | null> {
  try {
    const [first] = await ors.autocomplete(text);
    return first ? { ...first, label: shortLabel(first.label) } : null;
  } catch (err) {
    throw orsToHttpError(err);
  }
}

/** Ajustes guardados del usuario si su perfil guardado es el elegido; si no, ninguno. */
async function savedOverrides(
  db: Db,
  userId: string,
  profileSlug: string,
): Promise<MobilityOverrides> {
  const [row] = await db
    .select({ slug: mobilityProfiles.slug, overrides: userMobility.overrides })
    .from(userMobility)
    .innerJoin(mobilityProfiles, eq(mobilityProfiles.id, userMobility.profileId))
    .where(eq(userMobility.userId, userId));
  return row && row.slug === profileSlug ? { ...(row.overrides as MobilityOverrides) } : {};
}

/** Los lugares de la capa más cercanos a un punto (hasta 3, a menos de 2 km), del más cercano al más lejano. */
async function nearestPlaces(db: Db, layer: PlaceLayer, at: LonLat): Promise<NearbyPlace[]> {
  const point = sql`ST_SetSRID(ST_MakePoint(${at.lon}, ${at.lat}), 4326)`;
  const distance = sql<number>`ST_Distance(${officialFeatures.location}::geography, ${point}::geography)`;
  const rows = await db
    .select({
      title: officialFeatures.title,
      address: officialFeatures.address,
      lon: sql<number>`ST_X(${officialFeatures.location})`.mapWith(Number),
      lat: sql<number>`ST_Y(${officialFeatures.location})`.mapWith(Number),
      distanceM: distance.mapWith(Number),
      properties: officialFeatures.properties,
    })
    .from(officialFeatures)
    .where(
      and(
        eq(officialFeatures.layerSlug, layer),
        sql`ST_DWithin(${officialFeatures.location}::geography, ${point}::geography, ${PLACES_RADIUS_M})`,
      ),
    )
    .orderBy(distance)
    .limit(PLACES_MAX);
  return rows.map(({ properties, ...r }) => {
    const p = (properties ?? {}) as Record<string, unknown>;
    const s = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
    const details =
      layer === 'aseos'
        ? [s(p['accesibilidad']), s(p['horario'])].filter(Boolean).join(' · ') || null
        : typeof p['plazas'] === 'number'
          ? `${p['plazas']} ${p['plazas'] === 1 ? 'plaza' : 'plazas'}`
          : null;
    return { ...r, distanceM: Math.round(r.distanceM), details: details?.slice(0, 200) ?? null };
  });
}
