import { Router, type RequestHandler } from 'express';
import multer from 'multer';
import type { Db } from '../../db/client.js';
import { HttpError } from '../../middleware/error-handler.js';
import { optionalAuth, requireAuth } from '../../middleware/require-auth.js';
import { parseBody } from '../../middleware/validate.js';
import type { PhotoStorage } from './photo-storage.js';
import { MAX_PHOTO_BYTES, PHOTO_ERROR } from './photo.js';
import { createReportSchema } from './reports.schemas.js';
import { createReport, getPhoto, listActive, listMine } from './reports.service.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_PHOTO_BYTES, files: 1 },
});

/** Sube como mucho una foto ("photo"); los errores de multer se traducen a 400 en español. */
const singlePhoto: RequestHandler = (req, res, next) =>
  upload.single('photo')(req, res, (err: unknown) => {
    if (!err) return next();
    // Errores de multer (tamaño) y de busboy (formulario cortado o mal formado): siempre 400.
    next(new HttpError(400, PHOTO_ERROR));
  });

export function reportsRoutes(deps: {
  db: Db;
  jwtSecret: string;
  photos: PhotoStorage;
  createLimiter: RequestHandler;
}): Router {
  const router = Router();

  router.post('/', deps.createLimiter, requireAuth(deps), singlePhoto, async (req, res) => {
    const input = parseBody(createReportSchema, req.body);
    res.status(201).json(await createReport(deps, req.user!.id, input, req.file?.buffer));
  });

  router.get('/mine', requireAuth(deps), async (req, res) => {
    res.json({ reports: await listMine(deps.db, req.user!.id) });
  });

  router.get('/active', async (_req, res) => {
    res.json({ reports: await listActive(deps.db) });
  });

  router.get('/:id/photo', optionalAuth(deps), async (req, res) => {
    const data = await getPhoto(deps, String(req.params.id), req.user);
    res.set({ 'Content-Type': 'image/webp', 'Cache-Control': 'private, max-age=300' }).send(data);
  });

  return router;
}
