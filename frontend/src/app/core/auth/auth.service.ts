import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import type { AuthResult, PublicUser } from './auth.models';
import { ownLoader } from '../api/loading';

export const TOKEN_KEY = 'za_token';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly api = `${environment.apiUrl}/auth`;
  private readonly _user = signal<PublicUser | null>(null);
  private restoring: Promise<void> = Promise.resolve();

  readonly user = this._user.asReadonly();
  readonly isAdmin = computed(() => this._user()?.role === 'admin');

  token(): string | null {
    try {
      return localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  }

  async login(email: string, password: string): Promise<void> {
    this.save(
      await firstValueFrom(this.http.post<AuthResult>(`${this.api}/login`, { email, password }, { context: ownLoader() })),
    );
  }

  async register(name: string, email: string, password: string): Promise<void> {
    this.save(
      await firstValueFrom(
        this.http.post<AuthResult>(`${this.api}/register`, { name, email, password }, { context: ownLoader() }),
      ),
    );
  }

  /** Entra (o crea la cuenta) con el ID token que da el botón de Google. */
  async loginWithGoogle(credential: string): Promise<PublicUser> {
    const result = await firstValueFrom(
      this.http.post<AuthResult>(`${this.api}/google`, { credential }, { context: ownLoader() }),
    );
    this.save(result);
    return result.user;
  }

  /** Entra con la clave del enlace de acceso para el evaluador. */
  async loginAsEvaluator(key: string): Promise<PublicUser> {
    const result = await firstValueFrom(
      this.http.post<AuthResult>(`${this.api}/evaluator`, { key }, { context: ownLoader() }),
    );
    this.save(result);
    return result.user;
  }

  logout(): void {
    try {
      localStorage.removeItem(TOKEN_KEY);
    } catch {
      /* almacenamiento no disponible */
    }
    this._user.set(null);
  }

  /** Se resuelve cuando ha terminado la recuperación de sesión en curso (si la hay). */
  ready(): Promise<void> {
    return this.restoring;
  }

  /** Recupera la sesión al arrancar. Solo descarta el token si el servidor lo rechaza (401/403). */
  restoreSession(): Promise<void> {
    this.restoring = this.doRestore();
    return this.restoring;
  }

  private async doRestore(): Promise<void> {
    if (!this.token()) return;
    try {
      const { user } = await firstValueFrom(this.http.get<{ user: PublicUser }>(`${this.api}/me`));
      this._user.set(user);
    } catch (err) {
      if (err instanceof HttpErrorResponse && (err.status === 401 || err.status === 403)) {
        this.logout();
      }
    }
  }

  private save({ token, user }: AuthResult): void {
    try {
      localStorage.setItem(TOKEN_KEY, token);
    } catch {
      /* almacenamiento no disponible: la sesión dura lo que la pestaña */
    }
    this._user.set(user);
  }
}
