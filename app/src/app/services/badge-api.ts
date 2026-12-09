import { Service, inject } from '@angular/core';
import {
  Badgeowner,
  BadgeownerDetails,
  BadgeownerProfile,
  ClientAccount,
  Company,
  DataCenter,
  Hall,
  ManagedUser,
  ServerRoom
} from '../models/domain';
import { ApiClient } from './api-client';
import { Auth } from './auth';

@Service()
export class BadgeApi {
  private readonly api = inject(ApiClient);
  private readonly auth = inject(Auth);

  async companies(): Promise<Company[]> {
    const response = await this.api.get<{ companies: Company[] }>('/companies');
    return response.companies;
  }

  async clients(): Promise<ClientAccount[]> {
    const response = await this.api.get<{ clients: ClientAccount[] }>('/clients');
    return response.clients;
  }

  async users(): Promise<ManagedUser[]> {
    const response = await this.api.get<{ users: ManagedUser[] }>('/users');
    return response.users;
  }

  async dataCenters(): Promise<DataCenter[]> {
    const response = await this.api.get<{ dataCenters: DataCenter[] }>('/locations/data-centers');
    return response.dataCenters;
  }

  async halls(): Promise<Hall[]> {
    const response = await this.api.get<{ halls: Hall[] }>('/locations/halls');
    return response.halls;
  }

  async rooms(): Promise<ServerRoom[]> {
    const response = await this.api.get<{ rooms: ServerRoom[] }>('/locations/rooms');
    return response.rooms;
  }

  async badgeowners(): Promise<Badgeowner[]> {
    const response = await this.api.get<{ badgeowners: Badgeowner[] }>('/badgeowners');
    return response.badgeowners;
  }

  async badgeowner(id: string): Promise<BadgeownerDetails> {
    const response = await this.api.get<{ badgeowner: BadgeownerDetails }>(`/badgeowners/${id}`);
    return response.badgeowner;
  }

  async profile(): Promise<BadgeownerProfile> {
    const response = await this.api.get<{ profile: BadgeownerProfile }>('/profile');
    return response.profile;
  }

  createCompany(name: string): Promise<{ company: Company }> {
    return this.api.post<{ company: Company }>('/companies', { name }, this.csrfToken());
  }

  createClient(companyId: number, email: string, password: string): Promise<{ client: ClientAccount }> {
    return this.api.post<{ client: ClientAccount }>('/clients', { companyId, email, password }, this.csrfToken());
  }

  setClientStatus(id: string, status: ClientAccount['status']): Promise<{ id: string; status: ClientAccount['status'] }> {
    return this.api.patch<{ id: string; status: ClientAccount['status'] }>(
      `/clients/${id}/status`,
      { status },
      this.csrfToken()
    );
  }

  createAdmin(email: string, password: string, role: 'noc_admin' | 'security'): Promise<{ user: ManagedUser }> {
    return this.api.post<{ user: ManagedUser }>('/users', { email, password, role }, this.csrfToken());
  }

  setUserStatus(id: string, status: ManagedUser['status']): Promise<{ id: string; status: ManagedUser['status'] }> {
    return this.api.patch<{ id: string; status: ManagedUser['status'] }>(
      `/users/${id}/status`,
      { status },
      this.csrfToken()
    );
  }

  createBadgeowner(owner: {
    companyId?: number;
    email: string;
    password: string;
    firstName: string;
    lastName: string;
    phone?: string;
    badgeNumber: string;
    serialNumber: string;
    ownerType: 'long_term' | 'temporary';
    expiresAt?: string;
  }): Promise<{ badgeowner: Badgeowner }> {
    return this.api.post<{ badgeowner: Badgeowner }>('/badgeowners', owner, this.csrfToken());
  }

  setBadgeownerStatus(id: string, status: Badgeowner['status']): Promise<{ id: string; status: Badgeowner['status'] }> {
    return this.api.patch<{ id: string; status: Badgeowner['status'] }>(
      `/badgeowners/${id}/status`,
      { status },
      this.csrfToken()
    );
  }

  setRoomAccess(id: string, roomIds: number[]): Promise<{ badgeownerId: string; roomIds: string[] }> {
    return this.api.put<{ badgeownerId: string; roomIds: string[] }>(
      `/badgeowners/${id}/room-access`,
      { roomIds },
      this.csrfToken()
    );
  }

  saveProfile(
    profile: Pick<BadgeownerProfile, 'firstName' | 'lastName' | 'phone'>
  ): Promise<{ profile: Pick<BadgeownerProfile, 'firstName' | 'lastName' | 'phone'> }> {
    return this.api.patch<{ profile: Pick<BadgeownerProfile, 'firstName' | 'lastName' | 'phone'> }>(
      '/profile',
      profile,
      this.csrfToken()
    );
  }

  createDataCenter(name: string, address: string): Promise<{ dataCenter: DataCenter }> {
    return this.api.post<{ dataCenter: DataCenter }>(
      '/locations/data-centers',
      { name, address },
      this.csrfToken()
    );
  }

  createHall(dataCenterId: number, name: string): Promise<{ hall: Hall }> {
    return this.api.post<{ hall: Hall }>('/locations/halls', { dataCenterId, name }, this.csrfToken());
  }

  createRoom(hallId: number, companyId: number, name: string): Promise<{ room: ServerRoom }> {
    return this.api.post<{ room: ServerRoom }>(
      '/locations/rooms',
      { hallId, companyId, name },
      this.csrfToken()
    );
  }

  private csrfToken(): string | undefined {
    return this.auth.csrfToken() ?? undefined;
  }
}
