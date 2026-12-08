import { inject, Injectable, signal } from '@angular/core';
import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { firstValueFrom, timeout } from 'rxjs';
import { environment } from '../../../environments/environment';
import { BUSINESS_CONFIG } from '../../config/business.config';
import { readPlacedOrder } from '../../features/checkout/checkout-request';
import { readTracking } from '../models/tracking-contract';
import {
  Business,
  Cart,
  Category,
  CheckoutRequest,
  CustomerSession,
  CustomerProfile,
  LoyaltySummary,
  SavedAddress,
  Order,
  Product,
  DeliveryArea,
  PaymentTaxRule,
  OrderTracking,
  PromoQuote,
  PromoCheckoutStatus,
} from '../models/storefront.models';

@Injectable({ providedIn: 'root' })
export class StorefrontApi {
  private http = inject(HttpClient);
  private base = environment.apiBaseUrl;
  readonly cartImages = signal<Record<string, string>>({});
  private imageKey(id: string) { return `ecommerce:${BUSINESS_CONFIG.shortCode}:image:${id}`; }
  private rememberImage(id: string, image: string | undefined) {
    if (!image) return;
    this.cartImages.update(images => ({ ...images, [id]: image }));
    try { sessionStorage.setItem(this.imageKey(id), image); } catch { /* Optional image persistence. */ }
  }
  private savedImage(id: string): string | undefined {
    if (this.cartImages()[id]) return this.cartImages()[id];
    try { return sessionStorage.getItem(this.imageKey(id)) || undefined; } catch { return undefined; }
  }

  business() {
    return firstValueFrom(
      this.http.get<Business>('/storefront-api/business', {
        params: { code: BUSINESS_CONFIG.shortCode },
      }),
    );
  }
  private scope(businessId: string, businessLocationId: string) {
    return new HttpParams()
      .set('businessId', businessId)
      .set('businessLocationId', businessLocationId);
  }
  private get<T>(path: string, params?: HttpParams, headers?: HttpHeaders) {
    return firstValueFrom(
      this.http.get<T>(`${this.base}/ecommerceService/${path}`, { params, headers }),
    );
  }
  private post<T>(path: string, body: unknown, headers?: HttpHeaders) {
    return firstValueFrom(
      this.http.post<T>(`${this.base}/ecommerceService/${path}`, body, { headers }),
    );
  }
  async cityName(cityId: string) {
    if (!cityId) return '';
    const response = await firstValueFrom(
      this.http.post<unknown>(`${this.base}/setupService/City/get-city-by-id`, { id: cityId }),
    );
    const value = response as {
      name?: unknown;
      cityName?: unknown;
      city?: { name?: unknown; cityName?: unknown } | unknown;
      data?: { name?: unknown; cityName?: unknown } | unknown;
      result?: { name?: unknown; cityName?: unknown } | unknown;
    } | null;
    const nestedName = (candidate: unknown) => {
      if (!candidate || typeof candidate !== 'object') return '';
      const item = candidate as { name?: unknown; cityName?: unknown };
      return typeof item.name === 'string' ? item.name : typeof item.cityName === 'string' ? item.cityName : '';
    };
    return typeof value?.name === 'string' ? value.name
      : typeof value?.cityName === 'string' ? value.cityName
      : nestedName(value?.city) || nestedName(value?.data) || nestedName(value?.result);
  }
  private guest(token: string) {
    return new HttpHeaders({ 'X-Guest-Token': token });
  }
  async categories(b: string, l: string) {
    return (
      await this.get<{ categories: Category[] }>('EcommerceCatalog/categories', this.scope(b, l))
    ).categories;
  }
  private productRequests = new Map<string, Promise<Product[]>>();
  products(b: string, l: string) {
    const key = JSON.stringify([b, l]);
    const pending = this.productRequests.get(key);
    if (pending) return pending;
    const request = this.get<{ products: Product[] }>('EcommerceCatalog/products', this.scope(b, l))
      .then(response => response.products).finally(() => this.productRequests.delete(key));
    this.productRequests.set(key, request);
    return request;
  }
  syncProducts(businessId: string, businessLocationId: string, lastSyncDate: string | null) {
    return firstValueFrom(this.http.post<unknown>('/storefront-api/sync-products', {
      businessId,
      businessLocationId,
      lastSyncDate,
    }));
  }
  async popularProducts(b: string, l: string) {
    return (
      await this.get<{ products: Product[] }>(
        'EcommerceCatalog/popular-products',
        this.scope(b, l).set('take', 12),
      )
    ).products;
  }
  async deliveryAreas(businessId: string, cityName?: string) {
    let params = new HttpParams().set('businessId', businessId);
    if (cityName) params = params.set('cityName', cityName);
    return (
      await this.get<{ deliveryAreas: DeliveryArea[] }>(
        'EcommerceDeliveryArea/available-areas',
        params,
      )
    ).deliveryAreas;
  }
  async resolveBranch(businessId: string, deliveryAreaId: string) {
    return (
      await this.get<{ deliveryArea: DeliveryArea }>(
        'EcommerceDeliveryArea/resolve-branch',
        new HttpParams().set('businessId', businessId).set('deliveryAreaId', deliveryAreaId),
      )
    ).deliveryArea;
  }
  async tracking(orderNumber: string, mobileNumber: string) {
    return readTracking(
      await firstValueFrom(this.http.post<unknown>(
        `${this.base}/ecommerceService/EcommerceOrderTracking/get-status`, { orderNumber, mobileNumber },
      ).pipe(timeout(12000))),
    );
  }
  async product(slug: string, b: string, l: string) {
    const response = await this.get<{ product: Product; hasVariants?: boolean; variants?: import('../models/storefront.models').CatalogVariant[] }>(
      `EcommerceCatalog/product/${encodeURIComponent(slug)}`, this.scope(b, l),
    );
    const hasVariants = response.hasVariants ?? response.product.hasVariants ?? false;
    const variants = response.variants ?? response.product.variants ?? [];
    if (hasVariants && (!Array.isArray(variants) || !variants.length || variants.some(v =>
      !v.ecommerceProductId || !v.productVariantId || !v.name || !Number.isFinite(v.sellingPrice) || v.sellingPrice < 0)))
      throw new Error('Product options are unavailable. Please try again.');
    this.rememberImage(response.product.id, response.product.imageUrl);
    for (const variant of variants) this.rememberImage(variant.ecommerceProductId, variant.imageUrl || response.product.imageUrl);
    return { ...response.product, hasVariants, variants };
  }
  private normalizeCart(response: { cart: Omit<Cart, 'subtotal'> & { subTotal: number } }): Cart {
    const cart = response.cart as Omit<Cart, 'subtotal'> & {
      subTotal: number;
      originalSubTotal?: number;
      originalSubtotal?: number;
    };
    const subtotal = cart.subTotal;
    const originalSubtotal = cart.originalSubtotal ?? cart.originalSubTotal;
    const discountAmount = cart.discountAmount ?? (
      typeof originalSubtotal === 'number' && originalSubtotal > subtotal
        ? originalSubtotal - subtotal
        : 0
    );
    return { ...cart, subtotal, originalSubtotal, discountAmount,
      items: cart.items.map(item => ({ ...item, imageUrl: item.imageUrl || this.savedImage(item.ecommerceProductId) })),
    };
  }
  async quotePromoCode(cartId: string, guestToken: string, promoCode: string) {
    return this.post<PromoQuote>(
      `EcommerceCart/${encodeURIComponent(cartId)}/quote-promo-code`,
      { promoCode },
      this.guest(guestToken),
    );
  }
  async createCart(businessId: string, businessLocationId: string, guestToken?: string) {
    return this.normalizeCart(
      await this.post<{ cart: Omit<Cart, 'subtotal'> & { subTotal: number } }>(
        'EcommerceCart/create-or-get',
        { businessId, businessLocationId, ...(guestToken ? { guestToken } : {}) },
      ),
    );
  }
  async cart(id: string, token: string) {
    return this.normalizeCart(
      await this.get<{ cart: Omit<Cart, 'subtotal'> & { subTotal: number } }>(
        `EcommerceCart/${id}`,
        undefined,
        this.guest(token),
      ),
    );
  }
  add(id: string, token: string, ecommerceProductId: string, quantity: number) {
    return this.post<unknown>(
      `EcommerceCart/${id}/items`,
      { ecommerceProductId, quantity },
      this.guest(token),
    );
  }
  remove(id: string, token: string, item: string) {
    return firstValueFrom(
      this.http.delete(`${this.base}/ecommerceService/EcommerceCart/${id}/items/${item}`, {
        headers: this.guest(token),
      }),
    );
  }
  requestOtp(mobileNumber: string) {
    return this.post<unknown>('EcommerceCustomer/request-otp', { mobileNumber });
  }
  verifyOtp(body: {
    businessId: string;
    businessLocationId: string;
    mobileNumber: string;
    otp: string;
    fullName: string;
    email?: string | null;
  }) {
    return this.post<CustomerSession>('EcommerceCustomer/verify-otp', body);
  }
  async activePaymentTaxRules(businessId: string, businessLocationId: string) {
    const response = await this.get<{ paymentTaxRules?: PaymentTaxRule[] } | PaymentTaxRule[]>(
      'EcommercePaymentTaxRule/active',
      new HttpParams().set('businessId', businessId).set('businessLocationId', businessLocationId),
    );
    return Array.isArray(response) ? response : (response.paymentTaxRules ?? []);
  }
  async customerMe(token: string) {
    const response = await this.get<CustomerProfile | { customer: CustomerProfile }>(
      'EcommerceCustomer/me', undefined, new HttpHeaders({ 'X-Customer-Session': token }),
    );
    return ('customer' in response ? response.customer : response) as CustomerProfile;
  }
  async loyaltySummary(token: string) {
    const response = await this.get<LoyaltySummary | { loyalty: LoyaltySummary }>(
      'EcommerceCustomer/loyalty-summary', undefined,
      new HttpHeaders({ 'X-Customer-Session': token }),
    );
    return ('loyalty' in response ? response.loyalty : response) as LoyaltySummary;
  }
  async addresses(token: string) {
    const response = await this.get<SavedAddress[] | { addresses: SavedAddress[] }>(
      'EcommerceCustomer/addresses', undefined,
      new HttpHeaders({ 'X-Customer-Session': token }),
    );
    return Array.isArray(response) ? response : response.addresses;
  }
  address(token: string, id: string) {
    return this.get<SavedAddress>(
      `EcommerceCustomer/addresses/${encodeURIComponent(id)}`, undefined,
      new HttpHeaders({ 'X-Customer-Session': token }),
    );
  }
  saveAddress(token: string, body: Omit<SavedAddress, 'id' | 'businessLocationId' | 'branchName' | 'deliveryCharges'>) {
    return this.post<SavedAddress>('EcommerceCustomer/addresses', body,
      new HttpHeaders({ 'X-Customer-Session': token }));
  }
  updateAddress(token: string, id: string, body: Omit<SavedAddress, 'id' | 'businessLocationId' | 'branchName' | 'deliveryCharges'>) {
    return firstValueFrom(this.http.put<SavedAddress>(
      `${this.base}/ecommerceService/EcommerceCustomer/addresses/${encodeURIComponent(id)}`,
      body, { headers: new HttpHeaders({ 'X-Customer-Session': token }) },
    ));
  }
  setDefaultAddress(token: string, id: string) {
    return firstValueFrom(this.http.put(
      `${this.base}/ecommerceService/EcommerceCustomer/addresses/${encodeURIComponent(id)}/set-default`,
      {}, { headers: new HttpHeaders({ 'X-Customer-Session': token }) },
    ));
  }
  deleteAddress(token: string, id: string) {
    return firstValueFrom(this.http.delete(
      `${this.base}/ecommerceService/EcommerceCustomer/addresses/${encodeURIComponent(id)}`,
      { headers: new HttpHeaders({ 'X-Customer-Session': token }) },
    ));
  }
  async orders(b: string, locationOrToken: string, maybeToken?: string) {
    const locationId = maybeToken ? locationOrToken : '';
    const token = maybeToken ?? locationOrToken;
    let params = new HttpParams().set('businessId', b);
    if (locationId) params = params.set('businessLocationId', locationId);
    const response = await this.get<Order[] | { orders: Order[] }>(
      'EcommerceCustomer/my-orders',
      params,
      new HttpHeaders({ 'X-Customer-Session': token }),
    );
    return Array.isArray(response) ? response : response.orders;
  }
  order(number: string, token: string) {
    return this.get<Order>(
      `EcommerceOrder/by-order-number/${encodeURIComponent(number)}`,
      undefined,
      new HttpHeaders({ 'X-Customer-Session': token }),
    );
  }
  async checkout(body: CheckoutRequest, guest: string, session?: string) {
    let headers = this.guest(guest);
    if (session) headers = headers.set('X-Customer-Session', session);
    return readPlacedOrder(await this.post<unknown>('EcommerceOrder/place-order', body, headers));
  }
  async checkoutRaw(body: CheckoutRequest, guest: string, session?: string) {
    let headers = this.guest(guest);
    if (session) headers = headers.set('X-Customer-Session', session);
    return this.post<unknown>('EcommerceOrder/place-order', body, headers);
  }
  async promoCheckoutStatus(cartId: string, guest: string, session?: string) {
    let headers = this.guest(guest);
    if (session) headers = headers.set('X-Customer-Session', session);
    return this.get<PromoCheckoutStatus>(
      `EcommerceOrder/promo-checkout/${encodeURIComponent(cartId)}`,
      undefined,
      headers,
    );
  }
}
