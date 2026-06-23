import { HttpErrorResponse } from '@angular/common/http';
import { ApiError } from '../shared/models';

function isApiError(value: unknown): value is ApiError {
  return (
    typeof value === 'object' &&
    value !== null &&
    'error' in value &&
    typeof (value as { error: unknown }).error === 'object' &&
    (value as { error: { message?: unknown } }).error !== null &&
    typeof (value as { error: { message?: unknown } }).error.message === 'string'
  );
}

/**
 * Extract a human-readable message from an HttpErrorResponse, honoring the
 * backend's `{ error: { message } }` shape and falling back gracefully.
 */
export function extractErrorMessage(err: unknown, fallback = 'Something went wrong'): string {
  if (err instanceof HttpErrorResponse) {
    if (isApiError(err.error)) {
      return err.error.error.message;
    }
    if (err.status === 0) {
      return 'Cannot reach the server. Please check your connection.';
    }
    if (typeof err.error === 'string' && err.error.trim().length > 0) {
      return err.error;
    }
    return err.message || fallback;
  }
  if (err instanceof Error) {
    return err.message || fallback;
  }
  return fallback;
}
