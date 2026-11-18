import { Routes } from '@angular/router';
import { AccountPage } from './features/account/account.page';
import { HomePage } from './features/home/home.page';
import { NotFoundPage } from './features/not-found/not-found.page';

export const routes: Routes = [
  { path: '', component: HomePage, title: 'Zaragoza Accesible' },
  { path: 'cuenta', component: AccountPage, title: 'Mi cuenta · Zaragoza Accesible' },
  {
    path: 'admin',
    loadChildren: () => import('./features/admin/admin.routes').then((m) => m.ADMIN_ROUTES),
  },
  { path: '**', component: NotFoundPage, title: 'Página no encontrada · Zaragoza Accesible' },
];
