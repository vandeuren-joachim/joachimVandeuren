import { Routes } from '@angular/router';
import { authGuard, dashboardPageGuard } from './services/auth.guard';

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
    title: 'Badge management',
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'overview' },
      {
        path: 'overview',
        canActivate: [dashboardPageGuard],
        data: { dashboardPage: 'overview' },
        loadComponent: async () => {
          const module = await import('./pages/overview/overview');
          return module.Overview;
        },
        title: 'Overview'
      },
      {
        path: 'companies',
        canActivate: [dashboardPageGuard],
        data: { dashboardPage: 'companies' },
        loadComponent: async () => {
          const module = await import('./pages/companies/companies');
          return module.Companies;
        },
        title: 'Companies'
      },
      {
        path: 'clients',
        canActivate: [dashboardPageGuard],
        data: { dashboardPage: 'clients' },
        loadComponent: async () => {
          const module = await import('./pages/clients/clients');
          return module.Clients;
        },
        title: 'Client accounts'
      },
      {
        path: 'admin-accounts',
        canActivate: [dashboardPageGuard],
        data: { dashboardPage: 'admin-accounts' },
        loadComponent: async () => {
          const module = await import('./pages/admin-accounts/admin-accounts');
          return module.AdminAccounts;
        },
        title: 'Administrative accounts'
      },
      {
        path: 'server-rooms',
        canActivate: [dashboardPageGuard],
        data: { dashboardPage: 'server-rooms' },
        loadComponent: async () => {
          const module = await import('./pages/server-rooms/server-rooms');
          return module.ServerRooms;
        },
        title: 'Server rooms'
      },
      {
        path: 'badgeowners',
        canActivate: [dashboardPageGuard],
        data: { dashboardPage: 'badgeowners' },
        loadComponent: async () => {
          const module = await import('./pages/badgeowners/badgeowners');
          return module.Badgeowners;
        },
        title: 'Badgeowners'
      },
      {
        path: 'profile',
        canActivate: [dashboardPageGuard],
        data: { dashboardPage: 'profile' },
        loadComponent: async () => {
          const module = await import('./pages/profile/profile');
          return module.Profile;
        },
        title: 'My profile'
      }
    ]
  },
  { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
  { path: '**', redirectTo: 'dashboard' }
];
