import type { UserRole } from './user';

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
