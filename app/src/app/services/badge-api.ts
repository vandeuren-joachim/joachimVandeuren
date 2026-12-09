import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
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
import { environment } from '../../environments/environment';

@Service()
export class BadgeApi {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiUrl;

  companies(): Observable<Company[]> {
    return this.http.get<{ companies: Company[] }>(`${this.baseUrl}/companies`)
      .pipe(map((response) => response.companies));
  }

  clients(): Observable<ClientAccount[]> {
    return this.http.get<{ clients: ClientAccount[] }>(`${this.baseUrl}/clients`)
      .pipe(map((response) => response.clients));
  }

  users(): Observable<ManagedUser[]> {
    return this.http.get<{ users: ManagedUser[] }>(`${this.baseUrl}/users`)
      .pipe(map((response) => response.users));
  }

  dataCenters(): Observable<DataCenter[]> {
    return this.http.get<{ dataCenters: DataCenter[] }>(`${this.baseUrl}/locations/data-centers`)
      .pipe(map((response) => response.dataCenters));
  }

  halls(): Observable<Hall[]> {
    return this.http.get<{ halls: Hall[] }>(`${this.baseUrl}/locations/halls`)
      .pipe(map((response) => response.halls));
  }

  rooms(): Observable<ServerRoom[]> {
    return this.http.get<{ rooms: ServerRoom[] }>(`${this.baseUrl}/locations/rooms`)
      .pipe(map((response) => response.rooms));
  }

  badgeowners(): Observable<Badgeowner[]> {
    return this.http.get<{ badgeowners: Badgeowner[] }>(`${this.baseUrl}/badgeowners`)
      .pipe(map((response) => response.badgeowners));
  }

  badgeowner(id: string): Observable<BadgeownerDetails> {
    return this.http.get<{ badgeowner: BadgeownerDetails }>(`${this.baseUrl}/badgeowners/${id}`)
      .pipe(map((response) => response.badgeowner));
  }

  profile(): Observable<BadgeownerProfile> {
    return this.http.get<{ profile: BadgeownerProfile }>(`${this.baseUrl}/profile`)
      .pipe(map((response) => response.profile));
  }

  createCompany(name: string) {
    return this.http.post<{ company: Company }>(`${this.baseUrl}/companies`, { name });
  }

  createClient(companyId: number, email: string, password: string) {
    return this.http.post<{ client: ClientAccount }>(`${this.baseUrl}/clients`, {
      companyId,
      email,
      password
    });
  }

  setClientStatus(id: string, status: ClientAccount['status']) {
    return this.http.patch(`${this.baseUrl}/clients/${id}/status`, { status });
  }

  createAdmin(email: string, password: string, role: 'noc_admin' | 'security') {
    return this.http.post<{ user: ManagedUser }>(`${this.baseUrl}/users`, {
      email,
      password,
      role
    });
  }

  setUserStatus(id: string, status: ManagedUser['status']) {
    return this.http.patch(`${this.baseUrl}/users/${id}/status`, { status });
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
  }) {
    return this.http.post<{ badgeowner: Badgeowner }>(`${this.baseUrl}/badgeowners`, owner);
  }

  setBadgeownerStatus(id: string, status: Badgeowner['status']) {
    return this.http.patch(`${this.baseUrl}/badgeowners/${id}/status`, { status });
  }

  setRoomAccess(id: string, roomIds: number[]) {
    return this.http.put(`${this.baseUrl}/badgeowners/${id}/room-access`, { roomIds });
  }

  saveProfile(profile: Pick<BadgeownerProfile, 'firstName' | 'lastName' | 'phone'>) {
    return this.http.patch<{ profile: Pick<BadgeownerProfile, 'firstName' | 'lastName' | 'phone'> }>(
      `${this.baseUrl}/profile`,
      profile
    );
  }

  createDataCenter(name: string, address: string) {
    return this.http.post<{ dataCenter: DataCenter }>(
      `${this.baseUrl}/locations/data-centers`,
      { name, address }
    );
  }

  createHall(dataCenterId: number, name: string) {
    return this.http.post<{ hall: Hall }>(
      `${this.baseUrl}/locations/halls`,
      { dataCenterId, name }
    );
  }

  createRoom(hallId: number, companyId: number, name: string) {
    return this.http.post<{ room: ServerRoom }>(
      `${this.baseUrl}/locations/rooms`,
      { hallId, companyId, name }
    );
  }
}
