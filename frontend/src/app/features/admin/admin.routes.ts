import { Routes } from '@angular/router';
import { AdminShell } from './admin-shell/admin-shell';
import { DashboardPage } from './dashboard/dashboard.page';
import { AdminReportsPage } from './reports/admin-reports.page';
import { AdminProfilesPage } from './profiles/admin-profiles.page';
import { AdminReportTypesPage } from './report-types/admin-report-types.page';
import { AdminUsersPage } from './users/admin-users.page';

export const ADMIN_ROUTES: Routes = [
  {
    path: '',
    component: AdminShell,
    children: [
      { path: '', component: DashboardPage, title: 'Administración · Zaragoza Accesible' },
      { path: 'avisos', component: AdminReportsPage, title: 'Avisos · Administración · Zaragoza Accesible' },
      { path: 'usuarios', component: AdminUsersPage, title: 'Usuarios · Administración · Zaragoza Accesible' },
      { path: 'tipos', component: AdminReportTypesPage, title: 'Tipos de aviso · Administración · Zaragoza Accesible' },
      { path: 'perfiles', component: AdminProfilesPage, title: 'Perfiles · Administración · Zaragoza Accesible' },
    ],
  },
];
