import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface AccountStats {
  reports: { total: number; pending: number; accepted: number; resolved: number };
  savedPlaces: number;
  /** ISO 8601. */
  memberSince: string;
}

/** La propia cuenta (`/api/me`): resumen y borrado. */
@Injectable({ providedIn: 'root' })
export class AccountService {
  private readonly http = inject(HttpClient);
  private readonly api = `${environment.apiUrl}/me`;

  stats(): Promise<AccountStats> {
    return firstValueFrom(this.http.get<AccountStats>(`${this.api}/stats`));
  }

  deleteAccount(deleteReports: boolean): Promise<void> {
    return firstValueFrom(this.http.delete<void>(this.api, { body: { deleteReports } }));
  }
}
