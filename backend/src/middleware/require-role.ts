import type { RequestHandler } from 'express';
import { HttpError } from './error-handler.js';

/** Úsalo después de requireAuth: el rol viene del usuario cargado desde la base de datos. */
export function requireRole(role: 'admin'): RequestHandler {
  return (req, _res, next) => {
    if (req.user?.role !== role) return next(new HttpError(403, 'No tienes permiso'));
    next();
  };
}
