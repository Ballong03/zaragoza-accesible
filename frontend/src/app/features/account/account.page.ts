import { Component, inject } from '@angular/core';
import type { PublicUser } from '../../core/auth/auth.models';
import { AuthService } from '../../core/auth/auth.service';
import { AccountSummary } from './account-summary/account-summary';
import { DeleteAccount } from './delete-account/delete-account';
import { MobilitySettingsForm } from './mobility-settings/mobility-settings';
import { MyReports } from './my-reports/my-reports';
import { MySavedPlaces } from './saved-places/saved-places';

@Component({
  selector: 'app-account-page',
  imports: [AccountSummary, MobilitySettingsForm, MySavedPlaces, MyReports, DeleteAccount],
  host: { class: 'd-block za-page-narrow' },
  template: `
    <h1 class="mb-4">Mi cuenta</h1>
    @if (auth.user(); as u) {
      <div class="za-card p-3 p-md-4">
        <dl class="row mb-0">
          <dt class="col-sm-3">Nombre</dt>
          <dd class="col-sm-9">{{ u.name }}</dd>
          <dt class="col-sm-3">Email</dt>
          <dd class="col-sm-9">{{ u.email }}</dd>
          <dt class="col-sm-3">Tipo de cuenta</dt>
          <dd class="col-sm-9">{{ u.role === 'admin' ? 'Administrador' : 'Usuario' }}</dd>
          <dt class="col-sm-3">Inicias sesión con</dt>
          <dd class="col-sm-9 mb-0">{{ methods(u.loginMethods) }}</dd>
        </dl>
      </div>
      <app-account-summary />
      <app-mobility-settings />
      <app-my-saved-places />
      <app-my-reports />
      <app-delete-account />
    }
  `,
})
export class AccountPage {
  protected readonly auth = inject(AuthService);

  protected methods(m: PublicUser['loginMethods']): string {
    const list = m?.length ? m : ['password'];
    return list.map((x) => (x === 'google' ? 'Google' : 'Email y contraseña')).join(', ');
  }
}
