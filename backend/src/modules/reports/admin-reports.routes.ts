import { Router } from 'express';
import { z } from 'zod';
import type { Db } from '../../db/client.js';
import { requireAuth } from '../../middleware/require-auth.js';
import { requireRole } from '../../middleware/require-role.js';
import { parseBody } from '../../middleware/validate.js';
import {
  acceptReport,
  deleteReport,
  listForAdmin,
  rejectReport,
  resolveReport,
} from './admin-reports.service.js';
import type { PhotoStorage } from './photo-storage.js';

const listSchema = z.object({
  status: z
    .enum(['pendiente', 'aceptado', 'resuelto', 'revisar'], { error: 'Estado no válido' })
    .default('pendiente'),
});
const acceptSchema = z.object({
  expectedEndDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, { error: 'La fecha debe tener el formato AAAA-MM-DD' })
    .nullish(),
});

export function adminReportsRoutes(deps: {
  db: Db;
  jwtSecret: string;
  photos: PhotoStorage;
}): Router {
  const router = Router();
  router.use(requireAuth(deps), requireRole('admin'));

  router.get('/', async (req, res) => {
    const { status } = parseBody(listSchema, req.query);
    res.json({ reports: await listForAdmin(deps.db, status) });
  });

  router.post('/:id/accept', async (req, res) => {
    const { expectedEndDate } = parseBody(acceptSchema, req.body);
    res.json(
      await acceptReport(deps.db, String(req.params.id), req.user!.id, expectedEndDate ?? null),
    );
  });

  router.post('/:id/reject', async (req, res) => {
    await rejectReport(deps.db, deps.photos, String(req.params.id));
    res.status(204).end();
  });

  router.post('/:id/resolve', async (req, res) => {
    res.json(await resolveReport(deps.db, String(req.params.id)));
  });

  router.delete('/:id', async (req, res) => {
    await deleteReport(deps.db, deps.photos, String(req.params.id));
    res.status(204).end();
  });

  return router;
}
