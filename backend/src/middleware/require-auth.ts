import type { RequestHandler } from 'express';
import type { Db } from '../db/client.js';
import {
  BLOCKED_MESSAGE,
  findUserById,
  sessionRevoked,
  toPublicUser,
  type PublicUser,
} from '../modules/auth/auth.service.js';
import { verifyToken } from '../modules/auth/token.js';
import { HttpError } from './error-handler.js';

declare module 'express-serve-static-core' {
  interface Request {
    user?: PublicUser;
  }
}

/** Autentica con `Authorization: Bearer` y carga el usuario desde la base de datos en cada petición. */
export function requireAuth(deps: { db: Db; jwtSecret: string }): RequestHandler {
  return async (req, _res, next) => {
    const header = req.get('authorization') ?? '';
    const match = /^Bearer\s+(.+)$/i.exec(header);
    if (!match) return next(new HttpError(401, 'No autenticado'));

    let sub: string;
    let iat: number;
    try {
      ({ sub, iat } = verifyToken(match[1]!, deps.jwtSecret));
    } catch {
      return next(new HttpError(401, 'No autenticado'));
    }

    try {
      const user = await findUserById(deps.db, sub);
      if (!user || sessionRevoked(user, iat)) return next(new HttpError(401, 'No autenticado'));
      if (user.blocked) return next(new HttpError(403, BLOCKED_MESSAGE));
      req.user = toPublicUser(user);
      next();
    } catch (err) {
      next(err);
    }
  };
}

/** Como requireAuth, pero sin token (o con uno no válido) deja pasar como anónimo. */
export function optionalAuth(deps: { db: Db; jwtSecret: string }): RequestHandler {
  return async (req, _res, next) => {
    const match = /^Bearer\s+(.+)$/i.exec(req.get('authorization') ?? '');
    if (!match) return next();
    try {
      const { sub, iat } = verifyToken(match[1]!, deps.jwtSecret);
      const user = await findUserById(deps.db, sub);
      if (user && !user.blocked && !sessionRevoked(user, iat)) req.user = toPublicUser(user);
    } catch {
      /* token no válido: anónimo */
    }
    next();
  };
}
