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

/** Sugerencias de la IA para moderar (§7.7). Nunca deciden: las lee un administrador. */
export interface AdminReportAi {
  status: 'pendiente' | 'hecho' | 'error' | null;
  analyzedAt: string | null;
  suggestedType: { slug: string; name: string; icon: string } | null;
  summary: string | null;
  duplicates: {
    id: string;
    typeName: string;
    typeIcon: string;
    description: string;
    status: 'pendiente' | 'aceptado';
    distanceM: number;
  }[];
  suspicious: { flag: boolean; reasons: string[] };
}

export interface AdminReport extends PublicReport {
  author: { id: string; name: string; email: string; rejectedReports: number } | null;
  acceptedAt: string | null;
  resolvedAt: string | null;
  ai: AdminReportAi;
}

export const STATUS_LABEL: Record<ReportStatus, string> = {
  pendiente: 'Pendiente de revisión',
  aceptado: 'Aceptado',
  resuelto: 'Resuelto',
};
