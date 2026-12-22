import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AccountService } from '../../core/account/account.service';
import { AuthService } from '../../core/auth/auth.service';
import { AccountPage } from './account.page';

describe('AccountPage', () => {
  it('muestra nombre, email y tipo de cuenta', () => {
    TestBed.configureTestingModule({
      imports: [AccountPage],
      providers: [
        { provide: AccountService, useValue: { stats: () => new Promise(() => undefined) } },
        {
          provide: AuthService,
          useValue: {
            user: signal({ id: '1', name: 'Ana', email: 'ana@mail.com', role: 'admin' }),
          },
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

  it('muestra «Inicias sesión con: Google» según loginMethods', () => {
    for (const [methods, text] of [
      [['google'], 'Google'],
      [['password'], 'Email y contraseña'],
      [['password', 'google'], 'Email y contraseña, Google'],
    ] as const) {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        imports: [AccountPage],
        providers: [
          { provide: AccountService, useValue: { stats: () => new Promise(() => undefined) } },
          {
            provide: AuthService,
            useValue: {
              user: signal({
                id: '1',
                name: 'Ana',
                email: 'a@m.com',
                role: 'user',
                loginMethods: methods,
              }),
            },
          },
        ],
      });
      const f = TestBed.createComponent(AccountPage);
      f.detectChanges();
      const dts = [...(f.nativeElement as HTMLElement).querySelectorAll('dt')];
      const dt = dts.find((d) => d.textContent?.trim() === 'Inicias sesión con');
      expect(dt?.nextElementSibling?.textContent?.trim()).toBe(text);
    }
  });
});
