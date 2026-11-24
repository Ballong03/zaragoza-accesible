import { and, asc, desc, eq, inArray, lt, sql, type SQL } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import { reports, reportTypes, users } from '../../db/schema.js';
import { HttpError } from '../../middleware/error-handler.js';
import type { PhotoStorage } from './photo-storage.js';
import {
  reportColumns,
  toPublicReport,
  UUID_RE,
  type PublicReport,
  type ReportRow,
} from './reports.service.js';

export type AdminStatusFilter = 'pendiente' | 'aceptado' | 'resuelto' | 'revisar';

export interface AdminReport extends PublicReport {
  author: { id: string; name: string; email: string; rejectedReports: number } | null;
  acceptedAt: string | null;
  resolvedAt: string | null;
}

const NOT_FOUND = 'Aviso no encontrado.';
const NOT_PENDING = 'Este aviso ya no está pendiente.';
const NOT_ACCEPTED = 'Solo se pueden resolver avisos aceptados.';

/** Fecha de hoy en Zaragoza (YYYY-MM-DD). */
export const todayInMadrid = () =>
  new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });

function selectAdmin(db: Db) {
  return db
    .select({
      ...reportColumns,
      author: {
        id: users.id,
        name: users.name,
        email: users.email,
        rejectedReports: users.rejectedReports,
      },
    })
    .from(reports)
    .innerJoin(reportTypes, eq(reportTypes.id, reports.typeId))
    .leftJoin(users, eq(users.id, reports.userId));
}

type AdminRow = ReportRow & { author: AdminReport['author'] };
const toAdminReport = (r: AdminRow): AdminReport => ({
  ...toPublicReport(r),
  author: r.author?.id ? r.author : null,
  acceptedAt: r.acceptedAt?.toISOString() ?? null,
  resolvedAt: r.resolvedAt?.toISOString() ?? null,
});

export async function listForAdmin(
  db: Db,
  status: AdminStatusFilter,
  typeSlug?: string,
): Promise<AdminReport[]> {
  const q = selectAdmin(db);
  const byType: SQL | undefined = typeSlug ? eq(reportTypes.slug, typeSlug) : undefined;
  const rows =
    status === 'pendiente'
      ? await q.where(and(eq(reports.status, 'pendiente'), byType)).orderBy(asc(reports.createdAt))
      : status === 'revisar'
        ? await q
            .where(
              and(
                eq(reports.status, 'aceptado'),
                lt(reports.expectedEndDate, todayInMadrid()),
                byType,
              ),
            )
            .orderBy(asc(reports.expectedEndDate))
        : await q.where(and(eq(reports.status, status), byType)).orderBy(desc(reports.createdAt));
  return (rows as AdminRow[]).map(toAdminReport);
}

async function getAdmin(db: Db, id: string): Promise<AdminReport> {
  const [row] = await selectAdmin(db).where(eq(reports.id, id));
  return toAdminReport(row as AdminRow);
}

/** Distingue "no existe" (404) de "no está en el estado esperado" (409). */
async function notFoundOrConflict(db: Db, id: string, conflict: string): Promise<never> {
  const exists = await db.query.reports.findFirst({
    where: eq(reports.id, id),
    columns: { id: true },
  });
  throw new HttpError(exists ? 409 : 404, exists ? conflict : NOT_FOUND);
}

function checkId(id: string): void {
  if (!UUID_RE.test(id)) throw new HttpError(404, NOT_FOUND);
}

export async function acceptReport(
  db: Db,
  id: string,
  adminId: string,
  expectedEndDate: string | null,
): Promise<AdminReport> {
  checkId(id);
  if (expectedEndDate && expectedEndDate < todayInMadrid()) {
    throw new HttpError(400, 'La fecha prevista de fin no puede ser anterior a hoy.');
  }
  const updated = await db
    .update(reports)
    .set({ status: 'aceptado', acceptedBy: adminId, acceptedAt: new Date(), expectedEndDate })
    .where(and(eq(reports.id, id), eq(reports.status, 'pendiente')))
    .returning({ id: reports.id });
  if (!updated.length) await notFoundOrConflict(db, id, NOT_PENDING);
  return getAdmin(db, id);
}

/** Rechazar = borrar el aviso y sumar un rechazo al autor (atómico). La foto se borra después y su fallo solo se registra. */
export async function rejectReport(db: Db, photos: PhotoStorage, id: string): Promise<void> {
  checkId(id);
  const deleted = await db.transaction(async (tx) => {
    const [row] = await tx
      .delete(reports)
      .where(and(eq(reports.id, id), eq(reports.status, 'pendiente')))
      .returning({ userId: reports.userId, photoPath: reports.photoPath });
    if (row?.userId) {
      await tx
        .update(users)
        .set({ rejectedReports: sql`${users.rejectedReports} + 1` })
        .where(eq(users.id, row.userId));
    }
    return row;
  });
  if (!deleted) await notFoundOrConflict(db, id, NOT_PENDING);
  await removePhotoQuietly(photos, deleted!.photoPath);
}

export async function resolveReport(db: Db, id: string): Promise<AdminReport> {
  checkId(id);
  const updated = await db
    .update(reports)
    .set({ status: 'resuelto', resolvedAt: new Date() })
    .where(and(eq(reports.id, id), eq(reports.status, 'aceptado')))
    .returning({ id: reports.id });
  if (!updated.length) await notFoundOrConflict(db, id, NOT_ACCEPTED);
  return getAdmin(db, id);
}

export async function deleteReport(db: Db, photos: PhotoStorage, id: string): Promise<void> {
  checkId(id);
  const [row] = await db
    .delete(reports)
    .where(eq(reports.id, id))
    .returning({ photoPath: reports.photoPath });
  if (!row) throw new HttpError(404, NOT_FOUND);
  await removePhotoQuietly(photos, row.photoPath);
}

async function removePhotoQuietly(photos: PhotoStorage, photoPath: string | null): Promise<void> {
  if (!photoPath) return;
  try {
    await photos.remove(photoPath);
  } catch (err) {
    console.error(`No se pudo borrar la foto ${photoPath}:`, (err as Error).message);
  }
}

/** Edita tipo, descripción y fecha de fin de un aviso pendiente o aceptado (atómico). */
export async function updateReport(
  db: Db,
  id: string,
  patch: { type?: string; description?: string; expectedEndDate?: string | null },
): Promise<AdminReport> {
  checkId(id);
  const current = await db.query.reports.findFirst({
    where: eq(reports.id, id),
    columns: { typeId: true, expectedEndDate: true },
  });
  if (!current) throw new HttpError(404, 'Aviso no encontrado.');
  let typeId: number | undefined;
  if (patch.type !== undefined) {
    const t = await db.query.reportTypes.findFirst({ where: eq(reportTypes.slug, patch.type) });
    // Un tipo desactivado sigue valiendo para los avisos que ya lo tienen (no se puede asignar a otros).
    if (!t || (!t.active && t.id !== current.typeId))
      throw new HttpError(400, 'Tipo de aviso no válido.');
    typeId = t.id;
  }
  // Reenviar la misma fecha (aunque ya haya pasado) no es un cambio: los avisos de "Revisar" se pueden editar.
  if (
    patch.expectedEndDate &&
    patch.expectedEndDate !== current.expectedEndDate &&
    patch.expectedEndDate < todayInMadrid()
  ) {
    throw new HttpError(400, 'La fecha prevista de fin no puede ser anterior a hoy.');
  }
  const updated = await db
    .update(reports)
    .set({
      ...(typeId !== undefined ? { typeId } : {}),
      ...(patch.description !== undefined ? { description: patch.description } : {}),
      ...(patch.expectedEndDate !== undefined ? { expectedEndDate: patch.expectedEndDate } : {}),
    })
    .where(and(eq(reports.id, id), inArray(reports.status, ['pendiente', 'aceptado'])))
    .returning({ id: reports.id });
  if (!updated.length)
    await notFoundOrConflict(db, id, 'Los avisos resueltos no se pueden editar.');
  return getAdmin(db, id);
}
