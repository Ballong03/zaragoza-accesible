import { Routes } from '@angular/router';
import { adminGuard, authGuard } from './core/auth/auth.guards';
import { AccountPage } from './features/account/account.page';
import { LoginPage } from './features/auth/login/login.page';
import { RegisterPage } from './features/auth/register/register.page';
import { MapPage } from './features/map/map.page';
import { NewReportPage } from './features/reports/new-report/new-report.page';
import { NotFoundPage } from './features/not-found/not-found.page';

export const routes: Routes = [
  { path: '', component: MapPage, title: 'Zaragoza Accesible', data: { layout: 'full' } },
  { path: 'login', component: LoginPage, title: 'Iniciar sesión · Zaragoza Accesible' },
  { path: 'registro', component: RegisterPage, title: 'Crear cuenta · Zaragoza Accesible' },
  {
    path: 'cuenta',
    component: AccountPage,
    canActivate: [authGuard],
    title: 'Mi cuenta · Zaragoza Accesible',
  },
  {
    path: 'avisar',
    component: NewReportPage,
    canActivate: [authGuard],
    title: 'Avisar de un problema · Zaragoza Accesible',
  },
  {
    path: 'admin',
    canActivate: [adminGuard],
    loadChildren: () => import('./features/admin/admin.routes').then((m) => m.ADMIN_ROUTES),
  },
  { path: '**', component: NotFoundPage, title: 'Página no encontrada · Zaragoza Accesible' },
];
