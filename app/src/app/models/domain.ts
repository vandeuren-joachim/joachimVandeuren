export type Identifier = string | number;

export interface Company {
  id: Identifier;
  name: string;
  createdAt?: string;
}

export interface ClientAccount {
  id: Identifier;
  email: string;
  status: 'active' | 'disabled';
  companyId: Identifier;
  companyName: string;
}

export interface ManagedUser {
  id: Identifier;
  email: string;
  role: 'superadmin' | 'noc_admin' | 'security';
  status: 'active' | 'disabled';
}

export interface DataCenter {
  id: Identifier;
  name: string;
  address: string;
}

export interface Hall {
  id: Identifier;
  dataCenterId: Identifier;
  dataCenterName: string;
  name: string;
}

export interface ServerRoom {
  id: Identifier;
  name: string;
  companyId: Identifier;
  companyName: string;
  hallId: Identifier;
  hallName: string;
  dataCenterId: Identifier;
  dataCenterName: string;
}

export type BadgeownerStatus = 'active' | 'suspended' | 'revoked';

export interface Badgeowner {
  id: Identifier;
  companyId: Identifier;
  companyName: string;
  badgeNumber: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  ownerType: 'long_term' | 'temporary';
  status: BadgeownerStatus;
  expiresAt: string | null;
  email: string;
  serialNumber: string;
  badgeStatus: BadgeownerStatus | null;
  badgeValidUntil: string | null;
}

export interface BadgeownerDetails extends Badgeowner {
  rooms: Pick<ServerRoom, 'id' | 'name' | 'hallName' | 'dataCenterName'>[];
}

export interface BadgeownerProfile {
  id: Identifier;
  badgeNumber: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  ownerType: 'long_term' | 'temporary';
  status: BadgeownerStatus;
  expiresAt: string | null;
  email: string;
}
