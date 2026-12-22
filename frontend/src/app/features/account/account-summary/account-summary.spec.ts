import { TestBed } from '@angular/core/testing';
import { AccountService, type AccountStats } from '../../../core/account/account.service';
import { AccountSummary } from './account-summary';

async function render(stats: () => Promise<AccountStats>) {
  TestBed.configureTestingModule({
    imports: [AccountSummary],
    providers: [{ provide: AccountService, useValue: { stats } }],
  });
  const f = TestBed.createComponent(AccountSummary);
  f.detectChanges();
  await f.whenStable();
  f.detectChanges();
  return f.nativeElement as HTMLElement;
}

const base: AccountStats = {
  reports: { total: 0, pending: 0, accepted: 0, resolved: 0 },
  savedPlaces: 0,
  memberSince: '2026-12-03T10:00:00.000Z',
};

describe('AccountSummary', () => {
  it('cuenta avisos, resueltos y lugares, y lo dice en una frase', async () => {
    const el = await render(async () => ({
      ...base,
      reports: { total: 4, pending: 1, accepted: 1, resolved: 2 },
      savedPlaces: 1,
    }));
    const items = [...el.querySelectorAll('li')].map((li) => li.textContent!.replace(/\s+/g, ' ').trim());
    expect(items).toEqual(['4 avisos enviados', '2 ya resueltos', '1 lugar guardado']);
    expect(el.textContent).toContain(
      'De tus 4 avisos: 2 ya están resueltos, 1 está publicado y 1 espera revisión.',
    );
    expect(el.textContent).toContain('Tienes cuenta desde el 3 de diciembre de 2026.');
  });

  it('sin avisos anima a enviar el primero; con uno solo, frase en singular', async () => {
    expect((await render(async () => base)).textContent).toContain('sé el primero en avisar');
    TestBed.resetTestingModule();
    const el = await render(async () => ({ ...base, reports: { total: 1, pending: 0, accepted: 0, resolved: 1 } }));
    expect(el.textContent).toContain('Tu aviso ya está resuelto.');
  });

  it('si falla, lo dice en role=alert', async () => {
    const el = await render(() => Promise.reject(new Error('caído')));
    expect(el.querySelector('[role="alert"]')!.textContent).toContain('No se ha podido cargar el resumen');
  });
});
