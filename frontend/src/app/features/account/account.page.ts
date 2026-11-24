import { Component, inject } from '@angular/core';
import { AuthService } from '../../core/auth/auth.service';
import { MobilitySettingsForm } from './mobility-settings/mobility-settings';
import { MyReports } from './my-reports/my-reports';

@Component({
  selector: 'app-account-page',
  imports: [MobilitySettingsForm, MyReports],
  template: `
    <h1 class="mb-4">Mi cuenta</h1>
    @if (auth.user(); as u) {
      <dl class="row">
        <dt class="col-sm-3">Nombre</dt>
        <dd class="col-sm-9">{{ u.name }}</dd>
        <dt class="col-sm-3">Email</dt>
        <dd class="col-sm-9">{{ u.email }}</dd>
        <dt class="col-sm-3">Tipo de cuenta</dt>
        <dd class="col-sm-9">{{ u.role === 'admin' ? 'Administrador' : 'Usuario' }}</dd>
      </dl>
      <app-mobility-settings />
      <app-my-reports />
    }
  `,
})
export class AccountPage {
  protected readonly auth = inject(AuthService);
}
