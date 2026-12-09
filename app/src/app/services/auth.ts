import { HttpClient } from '@angular/common/http';
import { Service, computed, inject, signal } from '@angular/core';
import { tap } from 'rxjs';
import { environment } from '../../environments/environment';
import { LoginResponse, User } from '../models/user';

@Service()
export class Auth {
  private readonly http = inject(HttpClient);
  private readonly initialUser = this.readUser();
  readonly currentUser = signal<User | null>(this.initialUser);
  readonly token = signal<string | null>(
    this.initialUser ? sessionStorage.getItem('accessToken') : null
  );
  readonly isAuthenticated = computed(() => this.token() !== null && this.currentUser() !== null);

  login(email: string, password: string) {
    return this.http
      .post<LoginResponse>(`${environment.apiUrl}/auth/login`, { email, password })
      .pipe(
        tap((response) => {
          sessionStorage.setItem('accessToken', response.token);
          sessionStorage.setItem('currentUser', JSON.stringify(response.user));
          this.token.set(response.token);
          this.currentUser.set(response.user);
        })
      );
  }

  logout(): void {
    sessionStorage.removeItem('accessToken');
    sessionStorage.removeItem('currentUser');
    this.token.set(null);
    this.currentUser.set(null);
  }

  private readUser(): User | null {
    const stored = sessionStorage.getItem('currentUser');
    if (!stored) {
      return null;
    }
    try {
      const user: unknown = JSON.parse(stored);
      if (this.isUser(user)) {
        return user;
      }
    } catch (error) {
      if (!(error instanceof SyntaxError)) {
        throw error;
      }
    }

    if (stored) {
      sessionStorage.removeItem('currentUser');
      sessionStorage.removeItem('accessToken');
    }
    return null;
  }

  private isUser(value: unknown): value is User {
    if (typeof value !== 'object' || value === null) {
      return false;
    }
    const user = value as Record<string, unknown>;
    return typeof user['id'] === 'string'
      && typeof user['email'] === 'string'
      && ['superadmin', 'noc_admin', 'security', 'client', 'badgeowner'].includes(String(user['role']))
      && (typeof user['companyId'] === 'string' || user['companyId'] === null);
  }
}
