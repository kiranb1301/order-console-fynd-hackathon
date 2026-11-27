import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'catalogue' },
  {
    path: 'catalogue',
    title: 'New order · Order Console',
    loadComponent: () => import('./components/catalogue/catalogue.component').then((m) => m.CatalogueComponent),
  },
  {
    path: 'orders',
    title: 'Orders · Order Console',
    loadComponent: () => import('./components/orders/orders.component').then((m) => m.OrdersComponent),
  },
  {
    path: 'orders/:id',
    title: 'Order detail · Order Console',
    loadComponent: () =>
      import('./components/order-detail/order-detail.component').then((m) => m.OrderDetailComponent),
  },
  { path: '**', redirectTo: 'catalogue' },
];
