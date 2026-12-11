import type {
  BusinessLocation,
  CheckoutRequest,
  Order,
  DeliveryArea,
} from '../../core/models/storefront.models';
export interface CheckoutDetails {
  customerName: string;
  customerMobile: string;
  customerEmail: string;
  deliveryAddress: string;
  area: string;
  city: string;
  notes: string;
  paymentMethod?: 'Cash' | 'Card';
  paymentTransactionNo?: string | null;
}
export function buildCheckoutRequest(
  details: CheckoutDetails,
  cartId: string,
  mode: 'pickup' | 'delivery',
  location: BusinessLocation | undefined,
  deliveryArea: DeliveryArea | null,
): CheckoutRequest {
  if (!cartId) throw new Error('Your cart is unavailable. Please return to the menu.');
  if (mode === 'pickup') {
    if (!location) throw new Error('Choose a pickup branch before placing your order.');
    return {
      cartId,
      orderType: 'Pickup',
      customerName: details.customerName,
      customerMobile: details.customerMobile,
      ...(details.customerEmail.trim() ? { customerEmail: details.customerEmail.trim() } : {}),
      notes: details.notes,
      ...(details.paymentMethod ? { paymentMethod: details.paymentMethod } : {}),
      ...(details.paymentMethod === 'Card' ? { paymentTransactionNo: details.paymentTransactionNo ?? 'CARD-778899' } : {}),
    };
  }
  if (
    !deliveryArea?.id ||
    !Number.isFinite(deliveryArea.deliveryCharges) ||
    deliveryArea.deliveryCharges < 0
  )
    throw new Error('Choose a valid delivery area before placing your order.');
  if (deliveryArea.businessLocationId !== location?.id)
    throw new Error('The cart branch does not match the selected delivery area.');
  return {
    cartId,
    orderType: 'Delivery',
    deliveryAreaId: deliveryArea.id,
    customerName: details.customerName,
    customerMobile: details.customerMobile,
    ...(details.customerEmail.trim() ? { customerEmail: details.customerEmail.trim() } : {}),
    deliveryAddress: details.deliveryAddress,
    notes: details.notes,
    ...(details.paymentMethod ? { paymentMethod: details.paymentMethod } : {}),
    ...(details.paymentMethod === 'Card' ? { paymentTransactionNo: details.paymentTransactionNo ?? 'CARD-778899' } : {}),
  };
}
export function readPlacedOrder(response: unknown): Order {
  const value = response as { order?: Order } & Partial<Order>;
  const order = value?.order ?? value;
  if (!order || typeof order.orderNumber !== 'string' || !order.orderNumber.trim())
    throw new Error(
      'Order confirmation is unavailable. Please contact the restaurant before retrying.',
    );
  return order as Order;
}
