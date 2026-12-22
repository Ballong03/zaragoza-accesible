import { and, count, eq, ne } from 'drizzle-orm';
import { Router } from 'express';
import { z } from 'zod';
import type { Db } from '../../db/client.js';
import { reports, savedPlaces, users } from '../../db/schema.js';
import { HttpError } from '../../middleware/error-handler.js';
import { requireAuth } from '../../middleware/require-auth.js';
import { parseBody } from '../../middleware/validate.js';
import type { PhotoStorage } from '../reports/photo-storage.js';

const LAST_ADMIN =
  'Eres la única cuenta de administración: no se puede borrar sin dejar a otra persona como administradora.';
const deleteSchema = z.object({ deleteReports: z.boolean().optional() });

/**
 * La propia cuenta (`/api/me`): resumen de lo que has aportado y borrado de la cuenta.
 * Las rutas que calculas no se guardan (política de privacidad), así que no hay estadísticas de rutas.
 */
export function accountRoutes(deps: { db: Db; jwtSecret: string; photos: PhotoStorage }): Router {
  const router = Router();
  router.use(requireAuth(deps));

  router.get('/stats', async (req, res) => {
    const id = req.user!.id;
    const byStatus = await deps.db
      .select({ status: reports.status, n: count() })
      .from(reports)
      .where(eq(reports.userId, id))
      .groupBy(reports.status);
    const n = (s: string) => byStatus.find((r) => r.status === s)?.n ?? 0;
    const [places] = await deps.db
      .select({ n: count() })
      .from(savedPlaces)
      .where(eq(savedPlaces.userId, id));
    const [user] = await deps.db
      .select({ createdAt: users.createdAt })
      .from(users)
      .where(eq(users.id, id));
    res.json({
      reports: {
        total: byStatus.reduce((a, r) => a + r.n, 0),
        pending: n('pendiente'),
        accepted: n('aceptado'),
        resolved: n('resuelto'),
      },
      savedPlaces: places?.n ?? 0,
      memberSince: user!.createdAt.toISOString(),
    });
  });

  // Borra la cuenta: lugares y perfil se van con ella (cascade); los avisos quedan sin dueño (set null),
  // o se borran con sus fotos si se pide.
  router.delete('/', async (req, res) => {
    const { deleteReports } = parseBody(deleteSchema, req.body ?? {});
    const id = req.user!.id;
    const photoPaths = await deps.db.transaction(async (tx) => {
      const [me] = await tx
        .select({ role: users.role })
        .from(users)
        .where(eq(users.id, id))
        .for('update');
      if (!me) throw new HttpError(401, 'Sesión no válida');
      if (me.role === 'admin') {
        const [others] = await tx
          .select({ n: count() })
          .from(users)
          .where(and(eq(users.role, 'admin'), eq(users.blocked, false), ne(users.id, id)));
        if (!others?.n) throw new HttpError(409, LAST_ADMIN);
      }
      let paths: string[] = [];
      if (deleteReports) {
        const gone = await tx
          .delete(reports)
          .where(eq(reports.userId, id))
          .returning({ photoPath: reports.photoPath });
        paths = gone.map((g) => g.photoPath).filter((p): p is string => !!p);
      }
      await tx.delete(users).where(eq(users.id, id));
      return paths;
    });
    // Las fotos, fuera de la transacción: si alguna falla, la cuenta ya está borrada.
    for (const p of photoPaths) {
      try {
        await deps.photos.remove(p);
      } catch (err) {
        console.error(`No se pudo borrar la foto ${p}:`, (err as Error).message);
      }
    }
    res.status(204).end();
  });

  return router;
}
