import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ownLoader } from '../api/loading';
import type {
  AdminProfile,
  AdminReportType,
  AdminStats,
  AdminUser,
  Paged,
  ProfileInput,
  ReportTypeInput,
} from './admin.models';

export interface UserQuery {
  q?: string;
  role?: '' | 'user' | 'admin';
  blocked?: '' | 'true' | 'false';
  page?: number;
}

export interface OfficialSyncResult {
  slug: string;
  ok: boolean;
  count: number;
  discarded: number;
  error?: string;
}

@Injectable({ providedIn: 'root' })
export class AdminApiService {
  private readonly http = inject(HttpClient);
  private readonly api = `${environment.apiUrl}/admin`;

  /** Copia ya los datos abiertos del Ayuntamiento (lo mismo que la tarea diaria). */
  syncOfficial(): Promise<{ results: OfficialSyncResult[] }> {
    return firstValueFrom(this.http.post<{ results: OfficialSyncResult[] }>(`${this.api}/official/sync`, {}, { context: ownLoader() }));
  }

  stats(): Promise<AdminStats> {
    return firstValueFrom(this.http.get<AdminStats>(`${this.api}/stats`));
  }

  users(query: UserQuery): Promise<Paged<AdminUser>> {
    const params: Record<string, string> = {};
    for (const [k, v] of Object.entries(query)) if (v !== undefined && v !== '') params[k] = String(v);
    return firstValueFrom(this.http.get<Paged<AdminUser>>(`${this.api}/users`, { params, context: ownLoader() }));
  }

  updateUser(id: string, patch: { blocked?: boolean; role?: 'user' | 'admin' }): Promise<AdminUser> {
    return firstValueFrom(this.http.patch<AdminUser>(`${this.api}/users/${id}`, patch, { context: ownLoader() }));
  }

  async reportTypes(): Promise<AdminReportType[]> {
    return (await firstValueFrom(this.http.get<{ types: AdminReportType[] }>(`${this.api}/report-types`, { context: ownLoader() }))).types;
  }

  createType(body: ReportTypeInput): Promise<AdminReportType> {
    return firstValueFrom(this.http.post<AdminReportType>(`${this.api}/report-types`, body, { context: ownLoader() }));
  }

  updateType(id: number, patch: Partial<ReportTypeInput>): Promise<AdminReportType> {
    return firstValueFrom(this.http.patch<AdminReportType>(`${this.api}/report-types/${id}`, patch, { context: ownLoader() }));
  }

  async deleteType(id: number): Promise<void> {
    await firstValueFrom(this.http.delete(`${this.api}/report-types/${id}`, { context: ownLoader() }));
  }

  async profiles(): Promise<AdminProfile[]> {
    return (await firstValueFrom(this.http.get<{ profiles: AdminProfile[] }>(`${this.api}/profiles`, { context: ownLoader() }))).profiles;
  }

  createProfile(body: ProfileInput): Promise<AdminProfile> {
    return firstValueFrom(this.http.post<AdminProfile>(`${this.api}/profiles`, body, { context: ownLoader() }));
  }

  updateProfile(id: number, patch: Partial<ProfileInput>): Promise<AdminProfile> {
    return firstValueFrom(this.http.patch<AdminProfile>(`${this.api}/profiles/${id}`, patch, { context: ownLoader() }));
  }

  async deleteProfile(id: number): Promise<void> {
    await firstValueFrom(this.http.delete(`${this.api}/profiles/${id}`, { context: ownLoader() }));
  }
}
