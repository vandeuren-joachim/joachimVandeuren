import { Service, computed, inject, signal } from '@angular/core';
import { AuthResponse, User } from '../models/user';
import { ApiClient } from './api-client';
import { ApiRequestError } from './api-error';

@Service()
export class Auth {
  private readonly api = inject(ApiClient);
  readonly currentUser = signal<User | null>(null);
  readonly csrfToken = signal<string | null>(null);
  readonly isAuthenticated = computed(() => this.currentUser() !== null);
  private sessionChecked = false;
  private restoreSessionRequest?: Promise<User | null>;

  constructor() {
    sessionStorage.removeItem('accessToken');
    sessionStorage.removeItem('currentUser');
  }

  async login(email: string, password: string): Promise<void> {
    const response = await this.api.post<AuthResponse>('/auth/login', { email, password });
    this.setSession(response);
  }

  restoreSession(): Promise<User | null> {
    if (this.sessionChecked) {
      return Promise.resolve(this.currentUser());
    }
    if (this.restoreSessionRequest) {
      return this.restoreSessionRequest;
    }

    this.restoreSessionRequest = this.loadSession();
    return this.restoreSessionRequest;
  }

  async logout(): Promise<void> {
    await this.api.post<void>('/auth/logout', {}, this.csrfToken() ?? undefined);
    this.clearSession();
  }

  private async loadSession(): Promise<User | null> {
    try {
      const response = await this.api.get<AuthResponse>('/auth/me');
      this.setSession(response);
      return response.user;
    } catch (error) {
      this.restoreSessionRequest = undefined;
      if (error instanceof ApiRequestError && error.status === 401) {
        this.clearSession();
        return null;
      }
      throw error;
    }
  }

  private setSession(response: AuthResponse): void {
    this.currentUser.set(response.user);
    this.csrfToken.set(response.csrfToken);
    this.sessionChecked = true;
    this.restoreSessionRequest = undefined;
  }

  private clearSession(): void {
    this.currentUser.set(null);
    this.csrfToken.set(null);
    this.sessionChecked = true;
    this.restoreSessionRequest = undefined;
  }
}
