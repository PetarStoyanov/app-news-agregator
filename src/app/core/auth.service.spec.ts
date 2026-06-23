import { TestBed } from '@angular/core/testing';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { AuthService } from './auth.service';
import { API_BASE_URL } from './api.config';
import { AuthResponse, User } from '../shared/models';

const BASE = 'http://localhost:3000/api';

const user: User = {
  id: 'u1',
  email: 'a@b.com',
  hideUnmatched: false,
  createdAt: '2026-06-19T00:00:00.000Z',
};

describe('AuthService', () => {
  let service: AuthService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        AuthService,
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: BASE },
      ],
    });
    service = TestBed.inject(AuthService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('starts unauthenticated when no token is stored', () => {
    expect(service.isAuthenticated()).toBe(false);
    expect(service.token()).toBeNull();
  });

  it('login stores the token and sets the current user signal', () => {
    const res: AuthResponse = { token: 'jwt-123', user };

    let emitted: AuthResponse | undefined;
    service.login({ email: 'a@b.com', password: 'secret123' }).subscribe((r) => {
      emitted = r;
    });

    const req = httpMock.expectOne(`${BASE}/auth/login`);
    expect(req.request.method).toBe('POST');
    req.flush(res);

    expect(emitted).toEqual(res);
    expect(service.token()).toBe('jwt-123');
    expect(service.isAuthenticated()).toBe(true);
    expect(service.currentUser()).toEqual(user);
    expect(localStorage.getItem('news_aggregator_token')).toBe('jwt-123');
  });

  it('register stores the session like login', () => {
    service.register({ email: 'a@b.com', password: 'secret123' }).subscribe();
    const req = httpMock.expectOne(`${BASE}/auth/register`);
    req.flush({ token: 'reg-token', user });
    expect(service.token()).toBe('reg-token');
    expect(service.currentUser()).toEqual(user);
  });

  it('logout clears the token, user, and storage', () => {
    service.login({ email: 'a@b.com', password: 'secret123' }).subscribe();
    httpMock.expectOne(`${BASE}/auth/login`).flush({ token: 'jwt-123', user });

    service.logout();

    expect(service.token()).toBeNull();
    expect(service.currentUser()).toBeNull();
    expect(service.isAuthenticated()).toBe(false);
    expect(localStorage.getItem('news_aggregator_token')).toBeNull();
  });
});
