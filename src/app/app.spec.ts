import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { App } from './app';
import { AuthService } from './core/auth.service';
import { API_BASE_URL } from './core/api.config';

const BASE = 'http://localhost:3000/api';

describe('App', () => {
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: API_BASE_URL, useValue: BASE },
      ],
    }).compileComponents();
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('hides the primary nav when unauthenticated', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.app-nav')).toBeNull();
  });

  it('shows the nav and logout when authenticated', () => {
    const auth = TestBed.inject(AuthService);
    auth.login({ email: 'a@b.com', password: 'secret123' }).subscribe();
    httpMock.expectOne(`${BASE}/auth/login`).flush({
      token: 'jwt',
      user: { id: 'u1', email: 'a@b.com', hideUnmatched: false, createdAt: 'x' },
    });

    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.app-nav')).not.toBeNull();
    expect(compiled.querySelector('.btn-logout')?.textContent).toContain('Log out');
  });
});
