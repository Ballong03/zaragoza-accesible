import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AdminNav } from './admin-nav';

@Component({ template: '' })
class Empty {}

describe('AdminNav', () => {
  it('enlaza las cinco secciones y marca aria-current en la activa', async () => {
    TestBed.configureTestingModule({
      imports: [AdminNav],
      providers: [provideRouter([{ path: 'admin', component: Empty }, { path: 'admin/usuarios', component: Empty }])],
    });
    await TestBed.inject(Router).navigateByUrl('/admin/usuarios');
    const f = TestBed.createComponent(AdminNav);
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    const nav = el.querySelector('nav[aria-label="Administración"]')!;
    expect([...nav.querySelectorAll('a')].map((a) => a.textContent!.trim())).toEqual([
      'Panel',
      'Avisos',
      'Usuarios',
      'Tipos de aviso',
      'Perfiles',
    ]);
    expect(nav.querySelector('a[aria-current="page"]')?.textContent?.trim()).toBe('Usuarios');
  });
});
