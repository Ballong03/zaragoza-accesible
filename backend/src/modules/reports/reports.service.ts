import { and, desc, eq, sql, type SQL } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import { reports, reportTypes } from '../../db/schema.js';
import { HttpError } from '../../middleware/error-handler.js';
import type { PublicUser } from '../auth/auth.service.js';
import { isInZaragoza } from '../routing/zaragoza.js';
import type { PhotoStorage } from './photo-storage.js';
import { processPhoto } from './photo.js';
import { toPublicType, type PublicReportType } from './report-types.routes.js';
import type { CreateReportInput } from './reports.schemas.js';

export type ReportStatus = 'pendiente' | 'aceptado' | 'resuelto';

export interface PublicReport {
  id: string;
  type: PublicReportType;
  lon: number;
  lat: number;
  description: string;
  status: ReportStatus;
  hasPhoto: boolean;
  expectedEndDate: string | null;
  createdAt: string;
}

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PHOTO_NOT_FOUND = 'Foto no encontrada.';

/** Columnas comunes de un aviso con su tipo, listas para toPublicReport. */
export const reportColumns = {
  id: reports.id,
  userId: reports.userId,
  lon: sql<number>`ST_X(${reports.location})`.mapWith(Number),
  lat: sql<number>`ST_Y(${reports.location})`.mapWith(Number),
  description: reports.description,
  status: reports.status,
  photoPath: reports.photoPath,
  expectedEndDate: reports.expectedEndDate,
  createdAt: reports.createdAt,
  acceptedAt: reports.acceptedAt,
  resolvedAt: reports.resolvedAt,
  type: reportTypes,
};
export type ReportRow = {
  id: string;
  userId: string | null;
  lon: number;
  lat: number;
  description: string;
  status: ReportStatus;
  photoPath: string | null;
  expectedEndDate: string | null;
  createdAt: Date;
  acceptedAt: Date | null;
  resolvedAt: Date | null;
  type: typeof reportTypes.$inferSelect;
};

export const toPublicReport = (r: ReportRow): PublicReport => ({
  id: r.id,
  type: toPublicType(r.type),
  lon: r.lon,
  lat: r.lat,
  description: r.description,
  status: r.status,
  hasPhoto: Boolean(r.photoPath),
  expectedEndDate: r.expectedEndDate,
  createdAt: r.createdAt.toISOString(),
});

export function selectReports(db: Db, where: SQL | undefined) {
  return db
    .select(reportColumns)
    .from(reports)
    .innerJoin(reportTypes, eq(reportTypes.id, reports.typeId))
    .where(where);
}

export async function createReport(
  deps: { db: Db; photos: PhotoStorage },
  userId: string,
  input: CreateReportInput,
  photo?: Buffer,
): Promise<PublicReport> {
  if (!isInZaragoza(input)) throw new HttpError(400, 'El aviso debe estar dentro de Zaragoza.');
  const type = await deps.db.query.reportTypes.findFirst({
    where: eq(reportTypes.slug, input.type),
  });
  if (!type || !type.active) throw new HttpError(400, 'Tipo de aviso no válido.');

  // La foto se valida y procesa antes de tocar la base de datos.
  const photoPath = photo ? await deps.photos.save(await processPhoto(photo)) : null;
  try {
    const [row] = await deps.db
      .insert(reports)
      .values({
        userId,
        typeId: type.id,
        location: { x: input.lon, y: input.lat },
        description: input.description,
        photoPath,
      })
      .returning({ id: reports.id });
    const [created] = await selectReports(deps.db, eq(reports.id, row!.id));
    return toPublicReport(created!);
  } catch (err) {
    if (photoPath) await deps.photos.remove(photoPath).catch(() => undefined);
    throw err;
  }
}

export async function listMine(db: Db, userId: string): Promise<PublicReport[]> {
  const rows = await selectReports(db, eq(reports.userId, userId)).orderBy(desc(reports.createdAt));
  return rows.map(toPublicReport);
}

export async function listActive(db: Db): Promise<PublicReport[]> {
  const rows = await selectReports(db, eq(reports.status, 'aceptado')).orderBy(
    desc(reports.createdAt),
  );
  return rows.map(toPublicReport);
}

/** Foto de un aviso según quién la pide. 404 si no existe o no hay permiso (no revela el aviso). */
export async function getPhoto(
  deps: { db: Db; photos: PhotoStorage },
  id: string,
  viewer: PublicUser | undefined,
): Promise<Buffer> {
  if (!UUID_RE.test(id)) throw new HttpError(404, PHOTO_NOT_FOUND);
  const row = await deps.db.query.reports.findFirst({
    where: and(eq(reports.id, id)),
    columns: { status: true, userId: true, photoPath: true },
  });
  if (!row?.photoPath) throw new HttpError(404, PHOTO_NOT_FOUND);
  const allowed =
    row.status !== 'pendiente' || viewer?.role === 'admin' || (viewer && viewer.id === row.userId);
  if (!allowed) throw new HttpError(404, PHOTO_NOT_FOUND);
  const data = await deps.photos.read(row.photoPath);
  if (!data) throw new HttpError(404, PHOTO_NOT_FOUND);
  return data;
}
