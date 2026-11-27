import type { GoogleIdentity, GoogleVerifier } from '../../src/modules/auth/google-verifier.js';

/** Verificador falso: cada credential del mapa devuelve su identidad o lanza su error. */
export function fakeGoogle(map: Record<string, GoogleIdentity | Error>): GoogleVerifier {
  return {
    async verify(credential) {
      const v = map[credential];
      if (!v) throw new Error('token desconocido');
      if (v instanceof Error) throw v;
      return v;
    },
  };
}
