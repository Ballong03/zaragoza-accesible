import type { ProfileSettings } from '../routing/routing.models';

export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: 'user' | 'admin';
  blocked: boolean;
  createdAt: string;
  reportsSent: number;
  reportsAccepted: number;
  rejectedReports: number;
}

export interface AdminStats {
  users: number;
  blockedUsers: number;
  reports: { pendiente: number; aceptado: number; resuelto: number; revisar: number };
}

export interface AdminReportType {
  id: number;
  slug: string;
  name: string;
  icon: string;
  blocksPath: boolean;
  radiusM: number;
  active: boolean;
  sortOrder: number;
  reportsCount: number;
}
export type ReportTypeInput = Pick<AdminReportType, 'name' | 'icon' | 'blocksPath' | 'radiusM' | 'active'>;

export interface AdminProfile {
  id: number;
  slug: string;
  name: string;
  icon: string;
  description: string;
  settings: ProfileSettings;
  active: boolean;
  sortOrder: number;
  usersCount: number;
}
export type ProfileInput = Pick<AdminProfile, 'name' | 'icon' | 'description' | 'settings' | 'active'>;
