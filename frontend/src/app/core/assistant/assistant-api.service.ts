import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import type { AssistantReply, AssistantRequest } from './assistant.models';
import { ownLoader } from '../api/loading';

/** El servidor acepta como mucho 6 turnos de historial: se envían los más recientes. */
export const MAX_HISTORY = 6;

@Injectable({ providedIn: 'root' })
export class AssistantApiService {
  private readonly http = inject(HttpClient);
  private readonly api = environment.apiUrl;

  ask(body: AssistantRequest): Promise<AssistantReply> {
    return firstValueFrom(
      this.http.post<AssistantReply>(`${this.api}/assistant`, { ...body, history: body.history.slice(-MAX_HISTORY) }, {
        context: ownLoader(),
      }),
    );
  }
}
