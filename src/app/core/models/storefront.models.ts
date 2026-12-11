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
  imageUrls?: string[];
  brandId?: string | null;
  brandName?: string | null;
  brandDescription?: string | null;
  sellingPrice: number;
  originalPrice?: number;
  categoryId?: string;
  isAvailable?: boolean;
  maxOrderQuantity?: number;
  isPopular?: boolean;
  discountId?: string | null;
  discountName?: string | null;
  discountType?: string | null;
  discountValue?: number | null;
  discountPercentage?: number;
  discountAmount?: number;
  discountStartDate?: string | null;
  discountEndDate?: string | null;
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
  originalUnitPrice?: number;
  discountAmount?: number;
  discountId?: string | null;
  discountName?: string | null;
  discountType?: string | null;
  discountValue?: number | null;
  discountPercentage?: number;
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
  originalSubtotal?: number;
  discountAmount?: number;
  productDiscountAmount?: number;
  promoDiscountType?: string | null;
  promoDiscountValue?: number | null;
  promoDiscountAmount?: number;
  promoCode?: string | null;
}
export interface CustomerSession {
  customerSessionToken: string;
}
export interface CustomerProfile {
  id: string;
  posCustomerId?: string | null;
  groceryCustomerLinked?: boolean;
  mobileNumber: string;
  fullName: string;
  email?: string | null;
}
export interface LoyaltySummary {
  pointsBalance: number;
  pointsPerCurrencyUnit?: number;
  minimumRedeemPoints: number;
  availableCashValue: number;
  loyaltyProgramName?: string | null;
  membershipTierName?: string | null;
  membershipTierCode?: string | null;
  currency?: string | null;
  canRedeem: boolean;
}
export interface SavedAddress {
  id: string;
  label: string;
  address: string;
  deliveryAreaId: string;
  area: string;
  city: string;
  latitude?: number | null;
  longitude?: number | null;
  isDefault: boolean;
  businessLocationId?: string;
  branchName?: string;
  deliveryCharges?: number;
}
export interface Order {
  id?: string;
  orderNumber: string;
  status?: string;
  orderStatus?: string;
  grandTotal?: number;
  subTotal?: number;
  discountAmount?: number;
  taxRuleId?: string | null;
  taxRate?: number;
  taxAmount?: number;
  deliveryCharges?: number;
  totalAmount?: number;
  paymentMethod?: 'Cash' | 'Card' | string;
  paymentStatus?: string;
  loyaltySyncStatus?: string;
  loyaltyUserId?: string | null;
  loyaltySyncError?: string | null;
  externalWebhookStatus?: string;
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
  customerEmail?: string | null;
  notes: string;
  deliveryAreaId?: string | null;
  paymentMethod?: 'Cash' | 'Card';
  paymentTransactionNo?: string | null;
  promoCode?: string;
  expectedPromoDiscount?: number;
  expectedTotalAmount?: number;
}
export interface PromoQuote {
  previewOnly: boolean;
  cartId: string;
  originalSubTotal: number;
  productDiscountAmount: number;
  merchandiseSubTotal: number;
  promoDiscountType?: string | null;
  promoDiscountValue?: number | null;
  promoDiscountAmount: number;
  discountAmount: number;
  subTotal: number;
}
export interface PromoCheckoutStatus {
  message?: string;
  cartId: string;
  status: 'PromoPending' | 'PromoRejected' | string;
  order?: Order;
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
export interface PaymentTaxRule {
  id: string;
  businessId: string;
  businessLocationId: string;
  paymentMethod: 'Cash' | 'Card' | string;
  taxPercentage: number;
  effectiveFromUtc?: string | null;
  effectiveToUtc?: string | null;
  isActive?: boolean;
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
  imageUrls?: string[];
  brandId?: string | null;
  brandName?: string | null;
  brandDescription?: string | null;
  ecommerceProductId: string;
  productVariantId: string;
  name: string;
  originalPrice?: number;
  sellingPrice: number;
  discountType?: string | null;
  discountValue?: number | null;
  isAvailable?: boolean;
  maxOrderQuantity?: number;
}
