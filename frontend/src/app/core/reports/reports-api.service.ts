import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import type { AdminReport, AdminStatusFilter, PublicReport, PublicReportType } from './reports.models';
import { ownLoader } from '../api/loading';

@Injectable({ providedIn: 'root' })
export class ReportsApiService {
  private readonly http = inject(HttpClient);
  private readonly api = environment.apiUrl;

  async types(): Promise<PublicReportType[]> {
    return (await firstValueFrom(this.http.get<{ types: PublicReportType[] }>(`${this.api}/report-types`))).types;
  }

  async active(): Promise<PublicReport[]> {
    return (await firstValueFrom(this.http.get<{ reports: PublicReport[] }>(`${this.api}/reports/active`))).reports;
  }

  async mine(): Promise<PublicReport[]> {
    return (await firstValueFrom(this.http.get<{ reports: PublicReport[] }>(`${this.api}/reports/mine`, { context: ownLoader() }))).reports;
  }

  create(form: FormData): Promise<PublicReport> {
    return firstValueFrom(this.http.post<PublicReport>(`${this.api}/reports`, form, { context: ownLoader() }));
  }

  /** URL pública de la foto (válida sin sesión solo para avisos aceptados o resueltos). */
  photoUrl(id: string): string {
    return `${this.api}/reports/${id}/photo`;
  }

  /** Foto pedida con la sesión (avisos pendientes): devuelve una URL de objeto para <img>. */
  async photoBlobUrl(id: string): Promise<string> {
    const blob = await firstValueFrom(this.http.get(this.photoUrl(id), { responseType: 'blob' }));
    return URL.createObjectURL(blob);
  }

  async adminList(status: AdminStatusFilter, type?: string): Promise<AdminReport[]> {
    const params: Record<string, string> = type ? { status, type } : { status };
    return (await firstValueFrom(this.http.get<{ reports: AdminReport[] }>(`${this.api}/admin/reports`, { params, context: ownLoader() })))
      .reports;
  }

  update(
    id: string,
    patch: { type?: string; description?: string; expectedEndDate?: string | null },
  ): Promise<AdminReport> {
    return firstValueFrom(this.http.patch<AdminReport>(`${this.api}/admin/reports/${id}`, patch, { context: ownLoader() }));
  }

  accept(id: string, expectedEndDate?: string | null): Promise<AdminReport> {
    return firstValueFrom(
      this.http.post<AdminReport>(`${this.api}/admin/reports/${id}/accept`, { expectedEndDate: expectedEndDate || null }, { context: ownLoader() }),
    );
  }

  async reject(id: string): Promise<void> {
    await firstValueFrom(this.http.post(`${this.api}/admin/reports/${id}/reject`, {}, { context: ownLoader() }));
  }

  /** Pide a la IA que vuelva a analizar el aviso (solo sugerencias). */
  analyze(id: string): Promise<AdminReport> {
    return firstValueFrom(this.http.post<AdminReport>(`${this.api}/admin/reports/${id}/analyze`, {}, { context: ownLoader() }));
  }

  resolve(id: string): Promise<AdminReport> {
    return firstValueFrom(this.http.post<AdminReport>(`${this.api}/admin/reports/${id}/resolve`, {}, { context: ownLoader() }));
  }

  async remove(id: string): Promise<void> {
    await firstValueFrom(this.http.delete(`${this.api}/admin/reports/${id}`, { context: ownLoader() }));
  }
}
