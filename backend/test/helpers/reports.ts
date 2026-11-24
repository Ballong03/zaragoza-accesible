import { eq } from 'drizzle-orm';
import type { Db } from '../../src/db/client.js';
import { reports, reportTypes } from '../../src/db/schema.js';

/** Inserta un aviso directamente (sin pasar por el API). */
export async function insertReport(
  db: Db,
  opts: {
    lon: number;
    lat: number;
    type?: string;
    status?: 'pendiente' | 'aceptado' | 'resuelto';
    description?: string;
    userId?: string;
    createdAt?: Date;
  },
) {
  const t = await db.query.reportTypes.findFirst({
    where: eq(reportTypes.slug, opts.type ?? 'obras'),
  });
  const [r] = await db
    .insert(reports)
    .values({
      typeId: t!.id,
      location: { x: opts.lon, y: opts.lat },
      description: opts.description ?? 'Aviso de prueba',
      status: opts.status ?? 'aceptado',
      userId: opts.userId,
      ...(opts.createdAt && { createdAt: opts.createdAt }),
    })
    .returning();
  return r!;
}
