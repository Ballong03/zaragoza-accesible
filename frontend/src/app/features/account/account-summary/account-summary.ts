import { Component, inject, signal } from '@angular/core';
import { AccountService, type AccountStats } from '../../../core/account/account.service';
import { SkeletonList } from '../../../shared/skeleton-list/skeleton-list';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** «Lo que has aportado»: resumen de tu actividad. Las rutas no se guardan, así que no se cuentan. */
@Component({
  selector: 'app-account-summary',
  imports: [SkeletonList],
  template: `
    <section class="za-card p-3 p-md-4 mt-4" aria-labelledby="tu-actividad">
      <h2 id="tu-actividad" class="h4">Lo que has aportado</h2>
      @if (failed()) {
        <p class="alert alert-warning mb-0" role="alert">No se ha podido cargar el resumen. Inténtalo de nuevo más tarde.</p>
      } @else if (stats(); as s) {
        <ul class="za-stats">
          <li>
            <span class="za-stats__num">{{ s.reports.total }}</span>&ngsp;<span>{{ s.reports.total === 1 ? 'aviso enviado' : 'avisos enviados' }}</span>
          </li>
          <li>
            <span class="za-stats__num">{{ s.reports.resolved }}</span>&ngsp;<span>{{ s.reports.resolved === 1 ? 'ya resuelto' : 'ya resueltos' }}</span>
          </li>
          <li>
            <span class="za-stats__num">{{ s.savedPlaces }}</span>&ngsp;<span>{{ s.savedPlaces === 1 ? 'lugar guardado' : 'lugares guardados' }}</span>
          </li>
        </ul>
        <p class="mb-0">{{ sentence(s) }}</p>
        <p class="text-body-secondary small mt-2 mb-0">Tienes cuenta desde el {{ since(s.memberSince) }}.</p>
      } @else {
        <app-skeleton-list [rows]="1" />
      }
    </section>
  `,
  styles: `
    .za-stats {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 0.75rem;
      list-style: none;
      padding: 0;
      margin: 0 0 1rem;
      li {
        display: flex;
        flex-direction: column;
        padding: 0.75rem;
        border-radius: 12px;
        background: var(--za-cierzo);
      }
    }
    .za-stats__num {
      font-size: 1.75rem;
      font-weight: 700;
      line-height: 1.1;
      color: var(--za-ebro);
    }
  `,
})
export class AccountSummary {
  private readonly account = inject(AccountService);
  protected readonly stats = signal<AccountStats | null>(null);
  protected readonly failed = signal(false);

  constructor() {
    this.account.stats().then(
      (s) => this.stats.set(s),
      () => this.failed.set(true),
    );
  }

  protected sentence(s: AccountStats): string {
    const r = s.reports;
    if (r.total === 0) return 'Todavía no has enviado avisos. Si ves una obra o un ascensor roto, sé el primero en avisar: ayudas a quien va detrás.';
    if (r.total === 1)
      return `Tu aviso ${r.resolved ? 'ya está resuelto' : r.accepted ? 'está publicado' : 'espera revisión'}. Gracias por ayudar a que otras personas se muevan mejor.`;
    const parts = [
      r.resolved && `${plural(r.resolved, 'ya está resuelto', 'ya están resueltos')}`,
      r.accepted && `${plural(r.accepted, 'está publicado', 'están publicados')}`,
      r.pending && `${plural(r.pending, 'espera revisión', 'esperan revisión')}`,
    ].filter(Boolean) as string[];
    const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} y ${parts.at(-1)}` : parts[0];
    return `De tus ${plural(r.total, 'aviso', 'avisos')}: ${list}. Gracias por ayudar a que otras personas se muevan mejor.`;
  }

  protected since(iso: string): string {
    return new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso));
  }
}
