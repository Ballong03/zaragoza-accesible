import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom, map, Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ownLoader } from '../api/loading';
import type {
  LonLat,
  MobilitySettings,
  Place,
  PublicProfile,
  RouteRequest,
  RouteResult,
} from './routing.models';

@Injectable({ providedIn: 'root' })
export class RoutingApiService {
  private readonly http = inject(HttpClient);
  private readonly api = environment.apiUrl;

  async profiles(): Promise<PublicProfile[]> {
    const res = await firstValueFrom(this.http.get<{ profiles: PublicProfile[] }>(`${this.api}/profiles`));
    return res.profiles;
  }

  route(req: RouteRequest): Promise<RouteResult> {
    return firstValueFrom(this.http.post<RouteResult>(`${this.api}/routes`, req, { context: ownLoader() }));
  }

  geocode(q: string): Observable<Place[]> {
    return this.http
      .get<{ results: Place[] }>(`${this.api}/geocode`, { params: { q } })
      .pipe(map((r) => r.results));
  }

  async reverse(p: LonLat): Promise<string | null> {
    const res = await firstValueFrom(
      this.http.get<{ label: string | null }>(`${this.api}/geocode/reverse`, {
        params: { lon: String(p.lon), lat: String(p.lat) },
      }),
    );
    return res.label;
  }

  getMobility(): Promise<MobilitySettings> {
    return firstValueFrom(this.http.get<MobilitySettings>(`${this.api}/me/mobility`));
  }

  saveMobility(m: { profile: string; overrides: MobilitySettings['overrides'] }): Promise<MobilitySettings> {
    return firstValueFrom(this.http.put<MobilitySettings>(`${this.api}/me/mobility`, m));
  }
}
