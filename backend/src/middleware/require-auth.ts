import type { RequestHandler } from 'express';
import type { Db } from '../db/client.js';
import {
  BLOCKED_MESSAGE,
  findUserById,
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
    try {
      ({ sub } = verifyToken(match[1]!, deps.jwtSecret));
    } catch {
      return next(new HttpError(401, 'No autenticado'));
    }

    try {
      const user = await findUserById(deps.db, sub);
      if (!user) return next(new HttpError(401, 'No autenticado'));
      if (user.blocked) return next(new HttpError(403, BLOCKED_MESSAGE));
      req.user = toPublicUser(user);
      next();
    } catch (err) {
      next(err);
    }
  };
}
