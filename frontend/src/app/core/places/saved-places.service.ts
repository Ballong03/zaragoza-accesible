import { HttpClient } from '@angular/common/http';
import { effect, inject, Injectable, signal, untracked } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ownLoader } from '../api/loading';
import { AuthService } from '../auth/auth.service';
import type { Place } from '../routing/routing.models';

export interface SavedPlace {
  id: number;
  name: string;
  label: string;
  lon: number;
  lat: number;
}

const byName = (a: SavedPlace, b: SavedPlace) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' });

/** Lugares guardados de la persona con sesión. Sin sesión (o si falla la carga), la lista está vacía. */
@Injectable({ providedIn: 'root' })
export class SavedPlacesService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly api = `${environment.apiUrl}/me/places`;
  private readonly _places = signal<SavedPlace[]>([]);
  readonly places = this._places.asReadonly();
  private readonly _loaded = signal(false);
  /** true cuando ya se ha intentado cargar la lista de la persona actual. */
  readonly loaded = this._loaded.asReadonly();
  private readonly _failed = signal(false);
  /** true si la última carga falló: no se debe decir que no hay lugares. */
  readonly failed = this._failed.asReadonly();
  private loadedFor: string | null = null;

  constructor() {
    // Al cerrar sesión o cambiar de persona no deben quedar los lugares de la anterior.
    effect(() => {
      const id = this.auth.user()?.id ?? null;
      untracked(() => {
        if (id !== this.loadedFor) {
          this._places.set([]);
          this._loaded.set(false);
          this._failed.set(false);
          this.loadedFor = null;
          if (id) void this.load();
        }
      });
    });
  }

  async load(): Promise<void> {
    const id = this.auth.user()?.id;
    if (!id) return;
    // Se marca ya para no pedirlos dos veces mientras llega la respuesta.
    this.loadedFor = id;
    try {
      const { places } = await firstValueFrom(this.http.get<{ places: SavedPlace[] }>(this.api));
      if (this.auth.user()?.id !== id) return;
      this._places.set(places);
      this._failed.set(false);
    } catch {
      this._places.set([]);
      if (this.auth.user()?.id === id) this._failed.set(true);
    } finally {
      if (this.auth.user()?.id === id) this._loaded.set(true);
    }
  }

  async create(name: string, place: Place): Promise<SavedPlace> {
    const created = await firstValueFrom(
      this.http.post<SavedPlace>(this.api, { name, place }, { context: ownLoader() }),
    );
    this._places.update((l) => [...l, created].sort(byName));
    return created;
  }

  async update(id: number, patch: { name?: string; place?: Place }): Promise<SavedPlace> {
    const updated = await firstValueFrom(
      this.http.patch<SavedPlace>(`${this.api}/${id}`, patch, { context: ownLoader() }),
    );
    this._places.update((l) => l.map((p) => (p.id === id ? updated : p)).sort(byName));
    return updated;
  }

  async remove(id: number): Promise<void> {
    await firstValueFrom(this.http.delete(`${this.api}/${id}`, { context: ownLoader() }));
    this._places.update((l) => l.filter((p) => p.id !== id));
  }
}
