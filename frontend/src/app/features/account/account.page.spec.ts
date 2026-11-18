import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AuthService } from '../../core/auth/auth.service';
import { AccountPage } from './account.page';

describe('AccountPage', () => {
  it('muestra nombre, email y tipo de cuenta', () => {
    TestBed.configureTestingModule({
      imports: [AccountPage],
      providers: [
        {
          provide: AuthService,
          useValue: { user: signal({ id: '1', name: 'Ana', email: 'ana@mail.com', role: 'admin' }) },
        },
      ],
    });
    const f = TestBed.createComponent(AccountPage);
    f.detectChanges();
    const t = (f.nativeElement as HTMLElement).textContent!;
    expect(t).toContain('Ana');
    expect(t).toContain('ana@mail.com');
    expect(t).toContain('Administrador');
  });
});
