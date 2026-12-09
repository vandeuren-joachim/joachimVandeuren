import { CanActivateFn, Router } from '@angular/router';
import { inject } from '@angular/core';
import { canAccessDashboardPage } from '../pages/dashboard/dashboard-navigation';
import { Auth } from './auth';

export const authGuard: CanActivateFn = async (_route, state) => {
  const auth = inject(Auth);
  const router = inject(Router);
  const user = await auth.restoreSession();
  if (!user) {
    return router.createUrlTree(['/login']);
  }
  const requestedPath = state.url.split(/[?#]/, 1)[0].replace(/\/+$/, '');
  if (requestedPath === '/dashboard' && user.role === 'badgeowner') {
    return router.createUrlTree(['/dashboard/profile']);
  }
  return true;
};

export const dashboardPageGuard: CanActivateFn = (route) => {
  const auth = inject(Auth);
  const router = inject(Router);
  return canAccessDashboardPage(auth.currentUser()?.role, route.data['dashboardPage'])
    ? true
    : router.createUrlTree(['/dashboard/overview']);
};
