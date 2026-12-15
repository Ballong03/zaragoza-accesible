import { Routes } from '@angular/router';
import { adminGuard, authGuard } from './core/auth/auth.guards';
import { AccountPage } from './features/account/account.page';
import { AlertsPage } from './features/alerts/alerts.page';
import { LoginPage } from './features/auth/login/login.page';
import { EvaluatorAccessPage } from './features/auth/evaluator/evaluator-access.page';
import { RegisterPage } from './features/auth/register/register.page';
import { MapPage } from './features/map/map.page';
import { NewReportPage } from './features/reports/new-report/new-report.page';
import { NotFoundPage } from './features/not-found/not-found.page';
import { PrivacyPage } from './features/privacy/privacy.page';

export const routes: Routes = [
  { path: '', component: MapPage, title: 'Zaragoza a Paso · Rutas a pie accesibles por Zaragoza', data: { layout: 'full' } },
  { path: 'avisos', component: AlertsPage, title: 'Avisos · Zaragoza a Paso' },
  { path: 'login', component: LoginPage, title: 'Iniciar sesión · Zaragoza a Paso' },
  { path: 'acceso-evaluador', component: EvaluatorAccessPage, title: 'Acceso para la evaluación · Zaragoza a Paso' },
  { path: 'registro', component: RegisterPage, title: 'Crear cuenta · Zaragoza a Paso' },
  {
    path: 'cuenta',
    component: AccountPage,
    canActivate: [authGuard],
    title: 'Mi cuenta · Zaragoza a Paso',
  },
  {
    path: 'avisar',
    component: NewReportPage,
    canActivate: [authGuard],
    title: 'Avisar de un problema · Zaragoza a Paso',
  },
  {
    path: 'admin',
    canActivate: [adminGuard],
    loadChildren: () => import('./features/admin/admin.routes').then((m) => m.ADMIN_ROUTES),
  },
  { path: 'privacidad', component: PrivacyPage, title: 'Política de privacidad · Zaragoza a Paso' },
  { path: '**', component: NotFoundPage, title: 'Página no encontrada · Zaragoza a Paso' },
];
