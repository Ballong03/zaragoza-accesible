import type { OrsClient, Place } from '../../src/modules/routing/ors-client.js';
import { OrsError } from '../../src/modules/routing/ors-client.js';
import type { OrsGeojson } from '../../src/modules/routing/route-analysis.js';

type Outcome = OrsGeojson | OrsError;
/** Clave: 'wheelchair+restr' | 'wheelchair' | 'foot-walking'. */
export type DirectionsScript = Partial<
  Record<'wheelchair+restr' | 'wheelchair' | 'foot-walking', Outcome>
>;

export interface FakeOrs extends OrsClient {
  calls: { orsProfile: string; body: { options?: unknown } }[];
  places: Place[];
  /** Resultados por texto buscado; si el texto no está, se usa `places`. */
  placesByText: Record<string, Place[]>;
  autocompleteCalls: string[];
  reverseLabel: string | null;
}

/** failWhenAvoid: cualquier petición con avoid_polygons responde «sin ruta» (aviso imposible de esquivar). */
export function fakeOrs(
  script: DirectionsScript = {},
  opts: {
    failWhenAvoid?: boolean;
    failWhen?: (body: { options?: unknown }) => boolean;
    /** Error distinto de «sin ruta» para ciertas peticiones (p. ej. ORS rechaza una petición demasiado grande). */
    errorWhen?: (body: { options?: unknown }) => OrsError | null;
  } = {},
): FakeOrs {
  const fake: FakeOrs = {
    calls: [],
    places: [],
    placesByText: {},
    autocompleteCalls: [],
    reverseLabel: null,
    async directions(orsProfile, body) {
      const b = body as { options?: unknown };
      fake.calls.push({ orsProfile, body: b });
      if (opts.failWhen?.(b)) throw new OrsError('no-route', 'Sin ruta');
      const forced = opts.errorWhen?.(b);
      if (forced) throw forced;
      if (
        opts.failWhenAvoid &&
        (b.options as { avoid_polygons?: unknown } | undefined)?.avoid_polygons
      ) {
        throw new OrsError('no-route', 'Sin ruta');
      }
      const key = (
        orsProfile === 'wheelchair' && b.options ? 'wheelchair+restr' : orsProfile
      ) as keyof DirectionsScript;
      const out = script[key];
      if (!out) throw new OrsError('no-route', 'Sin ruta');
      if (out instanceof OrsError) throw out;
      return out;
    },
    async autocomplete(text) {
      fake.autocompleteCalls.push(text);
      return fake.placesByText[text] ?? fake.places;
    },
    async reverse() {
      return fake.reverseLabel;
    },
  };
  return fake;
}
