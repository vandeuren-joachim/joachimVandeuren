export type UserRole = 'superadmin' | 'noc_admin' | 'security' | 'client' | 'badgeowner';

export interface User {
  id: string;
  email: string;
  role: UserRole;
  companyId: string | null;
}

export interface AuthResponse {
  user: User;
  csrfToken: string;
}
