import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import type { OfficialWork } from './official.models';

@Injectable({ providedIn: 'root' })
export class OfficialWorksService {
  private readonly http = inject(HttpClient);
  private readonly api = environment.apiUrl;

  async works(): Promise<OfficialWork[]> {
    return (await firstValueFrom(this.http.get<{ works: OfficialWork[] }>(`${this.api}/official-works`))).works;
  }
}
