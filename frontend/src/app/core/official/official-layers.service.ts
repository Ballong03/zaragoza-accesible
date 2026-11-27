import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import type { OfficialFeature, OfficialLayer, OfficialSlug } from './official.models';
import { ownLoader } from '../api/loading';

@Injectable({ providedIn: 'root' })
export class OfficialLayersService {
  private readonly http = inject(HttpClient);
  private readonly api = environment.apiUrl;
  /** Cada capa se pide una vez por sesión (cambian una vez al día). */
  private readonly cache = new Map<OfficialSlug, Promise<OfficialFeature[]>>();

  async layers(): Promise<OfficialLayer[]> {
    return (await firstValueFrom(this.http.get<{ layers: OfficialLayer[] }>(`${this.api}/official-layers`))).layers;
  }

  features(slug: OfficialSlug): Promise<OfficialFeature[]> {
    let p = this.cache.get(slug);
    if (!p) {
      p = firstValueFrom(
        this.http.get<{ features: OfficialFeature[] }>(`${this.api}/official-layers/${slug}/features`, {
          context: ownLoader(),
        }),
      ).then((r) => r.features);
      p.catch(() => this.cache.delete(slug));
      this.cache.set(slug, p);
    }
    return p;
  }
}
