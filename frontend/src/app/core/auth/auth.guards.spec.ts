import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, UrlTree } from '@angular/router';
import { adminGuard, authGuard } from './auth.guards';
import { AuthService } from './auth.service';
import type { PublicUser } from './auth.models';

function setup(user: PublicUser | null, ready: Promise<void> = Promise.resolve()) {
  const u = signal(user);
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: AuthService, useValue: { user: u, ready: () => ready, isAdmin: () => u()?.role === 'admin' } },
    ],
  });
}
const run = (guard: typeof authGuard, url: string) =>
  TestBed.runInInjectionContext(() => guard({} as never, { url } as never)) as Promise<boolean | UrlTree>;
const ser = (r: boolean | UrlTree) => (r instanceof UrlTree ? TestBed.inject(Router).serializeUrl(r) : r);
const ana: PublicUser = { id: '1', name: 'Ana', email: 'a@a.es', role: 'user' };

describe('guards', () => {
  it('authGuard espera a que termine la recuperación de la sesión', async () => {
    let resolve!: () => void;
    const ready = new Promise<void>((r) => (resolve = r));
    setup(null, ready);
    const auth = TestBed.inject(AuthService) as unknown as {
      user: ReturnType<typeof signal<PublicUser | null>>;
    };
    const pending = run(authGuard, '/cuenta');
    auth.user.set(ana);
    resolve();
    expect(await pending).toBe(true);
  });

  it('authGuard redirige a /login?volver=/cuenta sin sesión', async () => {
    setup(null);
    expect(ser(await run(authGuard, '/cuenta'))).toBe('/login?volver=%2Fcuenta');
  });
  it('authGuard deja pasar con sesión', async () => {
    setup(ana);
    expect(await run(authGuard, '/cuenta')).toBe(true);
  });
  it('adminGuard redirige a /login sin sesión', async () => {
    setup(null);
    expect(ser(await run(adminGuard, '/admin'))).toBe('/login?volver=%2Fadmin');
  });
  it('adminGuard redirige a "" a un usuario sin rol de administrador', async () => {
    setup(ana);
    expect(ser(await run(adminGuard, '/admin'))).toBe('/');
  });
  it('adminGuard deja pasar a un administrador', async () => {
    setup({ ...ana, role: 'admin' });
    expect(await run(adminGuard, '/admin')).toBe(true);
  });
});
