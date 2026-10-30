import type { OrderTracking } from './storefront.models';
export function readTracking(response: unknown): OrderTracking {
  const value = response as {
    order?: OrderTracking;
    tracking?: OrderTracking;
    orderTracking?: OrderTracking;
  } & Partial<OrderTracking>;
  const tracking = value?.tracking ?? value?.orderTracking ?? value?.order ?? value;
  if (
    !tracking ||
    typeof tracking.orderNumber !== 'string' ||
    typeof tracking.orderStatus !== 'string' ||
    typeof tracking.paymentStatus !== 'string' ||
    typeof tracking.totalAmount !== 'number' ||
    !Number.isFinite(tracking.totalAmount)
  )
    throw new Error('The tracking response is unavailable.');
  return tracking as OrderTracking;
}
