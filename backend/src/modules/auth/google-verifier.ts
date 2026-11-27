import { OAuth2Client } from 'google-auth-library';

export interface GoogleIdentity {
  sub: string;
  email: string;
  emailVerified: boolean;
  name: string | null;
}

/** Comprueba un ID token de Google. Lanza si no es válido, caduca o es de otra aplicación. */
export interface GoogleVerifier {
  verify(credential: string): Promise<GoogleIdentity>;
}

interface IdTokenClient {
  verifyIdToken(opts: { idToken: string; audience: string }): Promise<{
    getPayload():
      { sub?: string; email?: string; email_verified?: boolean; name?: string } | undefined;
  }>;
}

/** Sin identificador de cliente devuelve null: el acceso con Google queda desactivado. */
export function createGoogleVerifier(
  clientId: string | undefined,
  client: IdTokenClient = new OAuth2Client(),
): GoogleVerifier | null {
  if (!clientId) return null;
  return {
    async verify(credential) {
      // Comprueba firma, emisor, caducidad y que la audiencia sea nuestro cliente.
      const ticket = await client.verifyIdToken({ idToken: credential, audience: clientId });
      const p = ticket.getPayload();
      if (!p?.sub || !p.email) throw new Error('El token de Google no trae sub o email');
      return {
        sub: p.sub,
        email: p.email,
        emailVerified: p.email_verified === true,
        name: p.name?.trim() || null,
      };
    },
  };
}
