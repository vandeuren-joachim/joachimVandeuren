import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Service, computed, inject, signal } from '@angular/core';
import { Observable, catchError, map, of, shareReplay, tap, throwError } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthResponse, User } from '../models/user';

@Service()
export class Auth {
  private readonly http = inject(HttpClient);
  readonly currentUser = signal<User | null>(null);
  readonly csrfToken = signal<string | null>(null);
  readonly isAuthenticated = computed(() => this.currentUser() !== null);
  private sessionChecked = false;
  private restoreSessionRequest?: Observable<User | null>;

  constructor() {
    sessionStorage.removeItem('accessToken');
    sessionStorage.removeItem('currentUser');
  }

  login(email: string, password: string) {
    return this.http
      .post<AuthResponse>(`${environment.apiUrl}/auth/login`, { email, password })
      .pipe(tap((response) => this.setSession(response)));
  }

  restoreSession(): Observable<User | null> {
    if (this.sessionChecked) {
      return of(this.currentUser());
    }
    if (this.restoreSessionRequest) {
      return this.restoreSessionRequest;
    }

    this.restoreSessionRequest = this.http
      .get<AuthResponse>(`${environment.apiUrl}/auth/me`)
      .pipe(
        tap((response) => this.setSession(response)),
        map((response) => response.user),
        catchError((error: unknown) => {
          this.restoreSessionRequest = undefined;
          if (error instanceof HttpErrorResponse && error.status === 401) {
            this.clearSession();
            return of(null);
          }
          return throwError(() => error);
        }),
        shareReplay({ bufferSize: 1, refCount: false })
      );
    return this.restoreSessionRequest;
  }

  logout() {
    return this.http
      .post<void>(`${environment.apiUrl}/auth/logout`, {})
      .pipe(tap(() => this.clearSession()));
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
