import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./features/storefront/storefront').then((m) => m.Storefront),
  },
  { path: '**', redirectTo: '' },
];
