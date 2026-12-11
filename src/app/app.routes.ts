import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: 'product/:slug',
    loadComponent: () => import('./features/storefront/retail-product-detail').then((m) => m.RetailProductDetail),
  },
  {
    path: 'products/:kind/:value',
    loadComponent: () => import('./features/storefront/retail-products').then((m) => m.RetailProducts),
  },
  {
    path: 'products/:kind',
    loadComponent: () => import('./features/storefront/retail-products').then((m) => m.RetailProducts),
  },
  {
    path: '',
    loadComponent: () => import('./features/storefront/storefront').then((m) => m.Storefront),
  },
  { path: '**', redirectTo: '' },
];
