export interface BusinessLocation {
  id: string;
  name: string;
  address: string;
  phone: string;
  city?: string;
  cityName?: string;
  published: boolean;
  deleted: boolean;
}
export interface Business {
  id: string;
  name: string;
  shortCode: string;
  logo?: string | null;
  published: boolean;
  deleted: boolean;
  businessLocations: BusinessLocation[];
}
export interface Category {
  id: string;
  name: string;
  imageUrl?: string | null;
  displayOrder?: number;
}
export interface Product {
  id: string;
  productId?: string;
  productVariantId?: string | null;
  hasVariants?: boolean;
  variants?: CatalogVariant[];
  name: string;
  slug: string;
  description?: string;
  imageUrl?: string;
  sellingPrice: number;
  originalPrice?: number;
  categoryId?: string;
  isAvailable?: boolean;
  maxOrderQuantity?: number;
  isPopular?: boolean;
}
export interface CartItem {
  imageUrl?: string;
  productId?: string;
  id: string;
  ecommerceProductId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}
export interface ProductVariant {
  id: string;
  productId: string;
  variantName: string;
  price: number;
}
export interface Cart {
  cartId: string;
  guestToken?: string;
  subtotal: number;
  itemCount: number;
  items: CartItem[];
}
export interface CustomerSession {
  customerSessionToken: string;
}
export interface Order {
  orderNumber: string;
  status?: string;
  orderStatus?: string;
  grandTotal?: number;
  items?: CartItem[];
}
export interface CheckoutRequest {
  cartId: string;
  orderType: 'Delivery' | 'Pickup';
  customerName: string;
  customerMobile: string;
  deliveryAddress?: string;
  area?: string;
  city?: string;
  customerEmail: string;
  notes: string;
  deliveryCharges?: number;
  deliveryAreaId?: string | null;
}
export interface DeliveryArea {
  id: string;
  areaName: string;
  cityName: string;
  businessLocationId: string;
  branchName: string;
  deliveryCharges: number;
  displayOrder?: number;
}
export interface OrderTracking {
  orderId?: string;
  orderType?: string | number;
  riderName?: string;
  dispatchedAt?: string;
  deliveredAt?: string;
  orderNumber: string;
  orderStatus: string;
  paymentStatus: string;
  totalAmount: number;
  orderDate: string;
  lastUpdatedAt?: string;
}

export interface CatalogVariant {
  imageUrl?: string;
  ecommerceProductId: string;
  productVariantId: string;
  name: string;
  originalPrice?: number;
  sellingPrice: number;
  isAvailable?: boolean;
  maxOrderQuantity?: number;
}
