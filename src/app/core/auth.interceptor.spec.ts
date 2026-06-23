import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { authInterceptor } from './auth.interceptor';
import { AuthService } from './auth.service';
import { API_BASE_URL } from './api.config';

const BASE = 'http://localhost:3000/api';

describe('authInterceptor', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let auth: AuthService;
  let router: { navigate: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    localStorage.clear();
    router = { navigate: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        AuthService,
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: BASE },
        { provide: Router, useValue: router },
      ],
    });
    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
  });

  afterEach(() => httpMock.verify());

  it('adds the Authorization header when a token is present', () => {
    auth.login({ email: 'a@b.com', password: 'secret123' }).subscribe();
    httpMock.expectOne(`${BASE}/auth/login`).flush({
      token: 'jwt-xyz',
      user: { id: 'u1', email: 'a@b.com', hideUnmatched: false, createdAt: 'x' },
    });

    http.get(`${BASE}/feed`).subscribe();
    const req = httpMock.expectOne(`${BASE}/feed`);
    expect(req.request.headers.get('Authorization')).toBe('Bearer jwt-xyz');
    req.flush({ items: [], total: 0, page: 1, pageSize: 20 });
  });

  it('omits the header when there is no token', () => {
    http.get(`${BASE}/feed`).subscribe();
    const req = httpMock.expectOne(`${BASE}/feed`);
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({ items: [], total: 0, page: 1, pageSize: 20 });
  });

  it('clears the session and redirects on a 401 from a protected endpoint', () => {
    auth.login({ email: 'a@b.com', password: 'secret123' }).subscribe();
    httpMock.expectOne(`${BASE}/auth/login`).flush({
      token: 'jwt-xyz',
      user: { id: 'u1', email: 'a@b.com', hideUnmatched: false, createdAt: 'x' },
    });
    expect(auth.isAuthenticated()).toBe(true);

    http.get(`${BASE}/feed`).subscribe({ error: () => undefined });
    httpMock
      .expectOne(`${BASE}/feed`)
      .flush({ error: { message: 'unauthorized' } }, { status: 401, statusText: 'Unauthorized' });

    expect(auth.isAuthenticated()).toBe(false);
    expect(router.navigate).toHaveBeenCalledWith(['/login']);
  });
});
