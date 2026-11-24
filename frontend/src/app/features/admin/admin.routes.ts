import { Routes } from '@angular/router';
import { DashboardPage } from './dashboard/dashboard.page';
import { AdminReportsPage } from './reports/admin-reports.page';
import { AdminUsersPage } from './users/admin-users.page';

export const ADMIN_ROUTES: Routes = [
  { path: '', component: DashboardPage, title: 'Administración · Zaragoza Accesible' },
  { path: 'avisos', component: AdminReportsPage, title: 'Avisos · Administración · Zaragoza Accesible' },
  { path: 'usuarios', component: AdminUsersPage, title: 'Usuarios · Administración · Zaragoza Accesible' },
];
