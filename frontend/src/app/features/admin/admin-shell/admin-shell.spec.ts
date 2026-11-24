import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AdminShell } from './admin-shell';

@Component({ template: `<h1>Hija</h1>` })
class Child {}

describe('AdminShell', () => {
  it('pinta la navegación de administración una sola vez y el contenido de la ruta hija', async () => {
    TestBed.configureTestingModule({
      imports: [AdminShell],
      providers: [provideRouter([{ path: 'admin', component: Child }])],
    });
    const f = TestBed.createComponent(AdminShell);
    await TestBed.inject(Router).navigateByUrl('/admin');
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    expect(el.querySelectorAll('nav[aria-label="Administración"]')).toHaveLength(1);
    expect(el.querySelector('.za-admin__nav')).not.toBeNull();
    expect(el.querySelector('.za-admin__content h1')?.textContent).toBe('Hija');
  });
});

describe('ADMIN_ROUTES', () => {
  it('cuelgan todas del AdminShell con sus títulos', async () => {
    const { ADMIN_ROUTES } = await import('../admin.routes');
    expect(ADMIN_ROUTES).toHaveLength(1);
    expect(ADMIN_ROUTES[0]!.component).toBe(AdminShell);
    expect(ADMIN_ROUTES[0]!.children!.map((r) => r.path)).toEqual(['', 'avisos', 'usuarios', 'tipos', 'perfiles']);
    for (const r of ADMIN_ROUTES[0]!.children!) expect(String(r.title)).toContain('Administración');
  });
});
