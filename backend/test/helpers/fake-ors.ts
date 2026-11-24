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
  reverseLabel: string | null;
}

/** failWhenAvoid: cualquier petición con avoid_polygons responde «sin ruta» (aviso imposible de esquivar). */
export function fakeOrs(
  script: DirectionsScript = {},
  opts: { failWhenAvoid?: boolean } = {},
): FakeOrs {
  const fake: FakeOrs = {
    calls: [],
    places: [],
    reverseLabel: null,
    async directions(orsProfile, body) {
      const b = body as { options?: unknown };
      fake.calls.push({ orsProfile, body: b });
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
    async autocomplete() {
      return fake.places;
    },
    async reverse() {
      return fake.reverseLabel;
    },
  };
  return fake;
}
