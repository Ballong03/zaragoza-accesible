import jwt from 'jsonwebtoken';

const EXPIRES_IN = '7d';

/** `expiresAt` acorta la sesión (nunca la alarga más de 7 días). */
export function signToken(userId: string, secret: string, expiresAt?: Date): string {
  const sevenDays = Math.floor(Date.now() / 1000) + 7 * 24 * 3600;
  const exp = expiresAt ? Math.min(sevenDays, Math.floor(expiresAt.getTime() / 1000)) : undefined;
  return exp
    ? jwt.sign({ sub: userId, exp }, secret, { algorithm: 'HS256' })
    : jwt.sign({ sub: userId }, secret, { algorithm: 'HS256', expiresIn: EXPIRES_IN });
}

/** Lanza un error si el token no es válido, ha caducado o no tiene `sub`. */
export function verifyToken(token: string, secret: string): { sub: string; iat: number } {
  const payload = jwt.verify(token, secret, { algorithms: ['HS256'] });
  if (
    typeof payload === 'string' ||
    typeof payload.sub !== 'string' ||
    typeof payload.iat !== 'number'
  ) {
    throw new Error('Token sin sub o sin iat');
  }
  return { sub: payload.sub, iat: payload.iat };
}
