import jwt from 'jsonwebtoken';

const EXPIRES_IN = '7d';

export function signToken(userId: string, secret: string): string {
  return jwt.sign({ sub: userId }, secret, { algorithm: 'HS256', expiresIn: EXPIRES_IN });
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
