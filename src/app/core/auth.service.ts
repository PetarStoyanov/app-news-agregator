import { HttpClient } from '@angular/common/http';
import { Service, computed, inject, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { API_BASE_URL } from './api.config';
import { AuthResponse, MeResponse, User } from '../shared/models';

const TOKEN_STORAGE_KEY = 'news_aggregator_token';

interface Credentials {
  email: string;
  password: string;
}

/**
 * Owns the authenticated session: the JWT token (persisted in localStorage) and
 * the current user. Exposes signals so components/guards react to auth changes.
 */
@Service()
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL);

  private readonly tokenSignal = signal<string | null>(this.readToken());
  private readonly currentUserSignal = signal<User | null>(null);

  readonly token = this.tokenSignal.asReadonly();
  readonly currentUser = this.currentUserSignal.asReadonly();
  readonly isAuthenticated = computed(() => this.tokenSignal() !== null);

  register(credentials: Credentials): Observable<AuthResponse> {
    return this.http
      .post<AuthResponse>(`${this.baseUrl}/auth/register`, credentials)
      .pipe(tap((res) => this.applySession(res)));
  }

  login(credentials: Credentials): Observable<AuthResponse> {
    return this.http
      .post<AuthResponse>(`${this.baseUrl}/auth/login`, credentials)
      .pipe(tap((res) => this.applySession(res)));
  }

  /** Re-hydrate the current user from a persisted token (e.g. on app start). */
  loadMe(): Observable<MeResponse> {
    return this.http
      .get<MeResponse>(`${this.baseUrl}/auth/me`)
      .pipe(tap((res) => this.currentUserSignal.set(res.user)));
  }

  /** Patch the in-memory user (e.g. after a preferences change). */
  setCurrentUser(user: User): void {
    this.currentUserSignal.set(user);
  }

  logout(): void {
    this.clearSession();
  }

  /** Clear token + user without navigating; used by the interceptor on 401. */
  clearSession(): void {
    this.tokenSignal.set(null);
    this.currentUserSignal.set(null);
    if (this.hasStorage()) {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  }

  private applySession(res: AuthResponse): void {
    this.tokenSignal.set(res.token);
    this.currentUserSignal.set(res.user);
    if (this.hasStorage()) {
      localStorage.setItem(TOKEN_STORAGE_KEY, res.token);
    }
  }

  private readToken(): string | null {
    return this.hasStorage() ? localStorage.getItem(TOKEN_STORAGE_KEY) : null;
  }

  private hasStorage(): boolean {
    return typeof localStorage !== 'undefined';
  }
}
