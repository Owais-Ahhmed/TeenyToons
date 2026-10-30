import { HttpErrorResponse } from '@angular/common/http';

export function apiMessage(error: unknown): string | undefined {
  if (!(error instanceof HttpErrorResponse) || typeof error.error !== 'object' || !error.error) return;
  const value = error.error.message ?? error.error.Message;
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, 500) : undefined;
}
