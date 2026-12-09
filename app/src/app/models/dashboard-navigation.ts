import { UserRole } from './user';

export type DashboardPageId =
  | 'overview'
  | 'companies'
  | 'clients'
  | 'admin-accounts'
  | 'server-rooms'
  | 'badgeowners'
  | 'profile';

export interface DashboardNavigationItem {
  id: DashboardPageId;
  label: string;
  roles: UserRole[];
}

export const dashboardNavigation: DashboardNavigationItem[] = [
  { id: 'overview', label: 'Overview', roles: ['superadmin', 'noc_admin', 'security', 'client', 'badgeowner'] },
  { id: 'companies', label: 'Companies', roles: ['superadmin'] },
  { id: 'clients', label: 'Clients', roles: ['superadmin', 'noc_admin', 'security'] },
  { id: 'admin-accounts', label: 'Admin accounts', roles: ['superadmin'] },
  { id: 'server-rooms', label: 'Server rooms', roles: ['superadmin', 'noc_admin', 'security', 'client'] },
  { id: 'badgeowners', label: 'Badgeowners', roles: ['superadmin', 'noc_admin', 'security', 'client'] },
  { id: 'profile', label: 'My profile', roles: ['badgeowner'] }
];

export function getDashboardNavigation(role: UserRole | undefined): DashboardNavigationItem[] {
  return role ? dashboardNavigation.filter((item) => item.roles.includes(role)) : [];
}

export function canAccessDashboardPage(role: UserRole | undefined, pageId: unknown): boolean {
  return Boolean(
    role
    && typeof pageId === 'string'
    && dashboardNavigation.some((item) => item.id === pageId && item.roles.includes(role))
  );
}
