import { Routes } from '@angular/router';
import { authGuard } from './services/auth.guard';

export const routes: Routes = [
  {
    path: 'login',
    loadComponent: async () => {
      const module = await import('./pages/login/login');
      return module.Login;
    },
    title: 'Sign in'
  },
  {
    path: 'dashboard',
    canActivate: [authGuard],
    loadComponent: async () => {
      const module = await import('./pages/dashboard/dashboard');
      return module.Dashboard;
    },
    title: 'Badge management'
  },
  { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
  { path: '**', redirectTo: 'dashboard' }
];
