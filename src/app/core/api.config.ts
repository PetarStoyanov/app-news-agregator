import { InjectionToken } from '@angular/core';

/**
 * Base URL for the backend REST API. Exposed as an InjectionToken so it can be
 * overridden in tests or per-environment without touching service code.
 */
export const API_BASE_URL = new InjectionToken<string>('API_BASE_URL', {
  providedIn: 'root',
  factory: () => 'http://localhost:3000/api',
});
