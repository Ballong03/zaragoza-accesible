// Contrato del API de avisos (ver backend/src/modules/reports).

export type ReportStatus = 'pendiente' | 'aceptado' | 'resuelto';
export type AdminStatusFilter = ReportStatus | 'revisar';

export interface PublicReportType {
  slug: string;
  name: string;
  icon: string;
  blocksPath: boolean;
}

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

export interface AdminReport extends PublicReport {
  author: { id: string; name: string; email: string; rejectedReports: number } | null;
  acceptedAt: string | null;
  resolvedAt: string | null;
}

export const STATUS_LABEL: Record<ReportStatus, string> = {
  pendiente: 'Pendiente de revisión',
  aceptado: 'Aceptado',
  resuelto: 'Resuelto',
};
