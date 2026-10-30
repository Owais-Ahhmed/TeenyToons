import { HttpErrorResponse } from '@angular/common/http';
import { TimeoutError } from 'rxjs';
import { apiMessage } from './api-message';

export function trackingError(error: unknown): string {
  if (error instanceof TimeoutError) return 'Order tracking took too long. Please try again.';
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) return 'Unable to reach order tracking. Check your connection and try again.';
    if (error.status >= 500) return 'The order tracking service is temporarily unavailable. Please try again later.';
    if (error.status === 429) return 'Too many tracking requests. Please wait before trying again.';
    if (error.status === 404) return apiMessage(error) ?? 'No order matched those details. Check the order number and checkout mobile number.';
    return apiMessage(error) ?? 'The tracking request was rejected. Check your details and try again.';
  }
  return 'The tracking service returned an unexpected response. Please try again later.';
}
