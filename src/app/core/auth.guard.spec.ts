import { TestBed } from '@angular/core/testing';
import { EnvironmentInjector, runInInjectionContext } from '@angular/core';
import {
  ActivatedRouteSnapshot,
  Router,
  RouterStateSnapshot,
  UrlTree,
} from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { authGuard } from './auth.guard';
import { AuthService } from './auth.service';

function runGuard() {
  return runInInjectionContext(TestBed.inject(EnvironmentInjector), () =>
    authGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
  );
}

describe('authGuard', () => {
  let auth: { isAuthenticated: () => boolean };

  beforeEach(() => {
    auth = { isAuthenticated: () => false };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: auth },
      ],
    });
  });

  it('redirects to /login when unauthenticated', () => {
    auth.isAuthenticated = () => false;
    const result = runGuard();
    const router = TestBed.inject(Router);
    expect(result).toBeInstanceOf(UrlTree);
    expect((result as UrlTree).toString()).toBe(router.parseUrl('/login').toString());
  });

  it('allows activation when authenticated', () => {
    auth.isAuthenticated = () => true;
    expect(runGuard()).toBe(true);
  });
});
