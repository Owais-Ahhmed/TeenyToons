import { apiMessage } from '../api/api-message';
import { computed, inject, Injectable, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { StorefrontApi } from '../api/storefront-api';
import { Business, Cart, Category, Product, DeliveryArea, CatalogVariant, CustomerProfile, LoyaltySummary, SavedAddress, PaymentTaxRule } from '../models/storefront.models';
import { BUSINESS_CONFIG } from '../../config/business.config';
import { DeliveryAddress } from '../../config/delivery-areas.config';
import { BrandTheme } from './brand-theme';

@Injectable({ providedIn: 'root' })
export class StorefrontStore {
  private readonly brandTheme = inject(BrandTheme);
  readonly api = inject(StorefrontApi);
  readonly business = signal<Business | null>(null);
  readonly locationId = signal('');
  readonly mode = signal<'delivery' | 'pickup'>('delivery');
  readonly products = signal<Product[]>([]);
  readonly heroProducts = signal<Product[]>([]);
  readonly categories = signal<Category[]>([]);
  readonly popularProducts = signal<Product[]>([]);
  readonly popularError = signal('');
  readonly deliveryMapping = signal<DeliveryArea | null>(null);
  readonly paymentTaxRules = signal<PaymentTaxRule[]>([]);
  readonly paymentTaxError = signal('');
  readonly deliveryCharge = computed(() => this.mode() === 'pickup' ? 0 : (this.deliveryMapping()?.deliveryCharges ?? null));
  readonly orderTotal = computed(() => {
    const fee = this.deliveryCharge();
    return fee === null ? null : (this.cart()?.subtotal ?? 0) + fee;
  });
  readonly catalogLoaded = signal(false);
  readonly cart = signal<Cart | null>(null);
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly preview = signal(false);
  readonly guestToken = signal('');
  readonly sessionToken = signal('');
  readonly customer = signal<CustomerProfile | null>(null);
  readonly loyalty = signal<LoyaltySummary | null>(null);
  readonly loyaltyError = signal('');
  readonly deliveryAddress = signal<DeliveryAddress | null>(null);
  private syncStorageKey(locationId: string) {
    return `ecommerce:${BUSINESS_CONFIG.shortCode}:${locationId}:product-sync`;
  }
  private readLastSyncDate(locationId: string) {
    try {
      const value = localStorage.getItem(this.syncStorageKey(locationId));
      return value && !Number.isNaN(Date.parse(value)) ? value : null;
    } catch {
      return null;
    }
  }
  private async syncCatalog(businessId: string, locationId: string) {
    const response = await this.api.syncProducts(
      businessId,
      locationId,
      null,
    );
    const returnedDate =
      response && typeof response === 'object' && 'lastSyncDate' in response &&
      typeof response.lastSyncDate === 'string' && !Number.isNaN(Date.parse(response.lastSyncDate))
        ? response.lastSyncDate
        : new Date().toISOString();
    try { localStorage.setItem(this.syncStorageKey(locationId), returnedDate); } catch { /* Optional persistence. */ }
  }
  setDeliveryAddress(address: DeliveryAddress) {
    this.preview.set(false);
    this.error.set('');
    this.deliveryAddress.set(address);
    this.mode.set('delivery');
    try {
      sessionStorage.setItem(
        `ecommerce:${BUSINESS_CONFIG.shortCode}:delivery`,
        JSON.stringify(address),
      );
    } catch {
      /* Address selection still works when browser storage is unavailable. */
    }
  }
  readonly locations = computed(() =>
    (this.business()?.businessLocations ?? []).filter((l) => l.published && !l.deleted),
  );
  paymentTaxRate(paymentMethod: 'Cash' | 'Card') {
    const rule = this.paymentTaxRules().find(item => item.paymentMethod.toLowerCase() === paymentMethod.toLowerCase());
    return Number.isFinite(rule?.taxPercentage) ? Number(rule!.taxPercentage) : null;
  }
  async loadPaymentTaxRules() {
    const business = this.business();
    const location = this.locationId();
    if (!business || !location) return;
    this.paymentTaxError.set('');
    try {
      this.paymentTaxRules.set(await this.api.activePaymentTaxRules(business.id, location));
    } catch {
      this.paymentTaxRules.set([]);
      this.paymentTaxError.set('Payment taxes are temporarily unavailable.');
    }
  }
  readonly location = computed(() => this.locations().find((l) => l.id === this.locationId()));
  readonly deliveryLocationId = computed(() => this.deliveryMapping()?.businessLocationId || '');
  async useDelivery(refresh = false) {
    const business = this.business();
    const areaId = this.deliveryAddress()?.deliveryAreaId;
    if (!business || !areaId) {
      this.error.set('Choose a delivery area before browsing the delivery menu.');
      return false;
    }
    this.loading.set(true);
    this.error.set('');
    try {
      const mapping = await this.api.resolveBranch(business.id, areaId);
      if (this.deliveryAddress()?.deliveryAreaId !== areaId) return false;
      if (
        !mapping ||
        mapping.id !== areaId ||
        !mapping.businessLocationId ||
        !Number.isFinite(mapping.deliveryCharges) ||
        mapping.deliveryCharges < 0
      )
        throw new Error('This delivery area is unavailable. Please select another area.');
      this.deliveryMapping.set(mapping);
      this.setDeliveryAddress({
        ...this.deliveryAddress()!,
        area: mapping.areaName,
        city: mapping.cityName,
      });
      const id = mapping.businessLocationId;
      if (this.locationId() === id && this.cart() && !this.preview()) {
        this.mode.set('delivery');
        if (refresh) await this.refreshCatalog();
        return true;
      }
      await this.select('delivery', id);
      return this.locationId() === id && !!this.cart();
    } catch (e) {
      this.deliveryMapping.set(null);
      this.locationId.set('');
      this.cart.set(null);
      this.products.set([]);
      this.popularProducts.set([]);
      this.categories.set([]);
      this.catalogLoaded.set(false);
      this.guestToken.set('');
      this.sessionToken.set('');
      this.fail(e);
      return false;
    } finally {
      this.loading.set(false);
    }
  }
  private storageKey() {
    return `ecommerce:${BUSINESS_CONFIG.shortCode}:${this.locationId()}`;
  }
  async initialize() {
    try {
      const saved = sessionStorage.getItem(`ecommerce:${BUSINESS_CONFIG.shortCode}:delivery`);
      if (saved) {
        const address = JSON.parse(saved);
        if (
          typeof address.city === 'string' &&
          typeof address.area === 'string' &&
          typeof address.deliveryAreaId === 'string' &&
          !!address.deliveryAreaId &&
          (address.lat === null || typeof address.lat === 'number') &&
          (address.lng === null || typeof address.lng === 'number')
        )
          this.deliveryAddress.set(address);
      }
    } catch {
      /* Optional browser persistence. */
    }
    this.loading.set(true);
    this.error.set('');
    try {
      const business = await this.api.business();
      if (!business.published || business.deleted)
        throw new Error('This business is not accepting online orders.');
      const cityIds = [...new Set(
        business.businessLocations
          .filter((location) => !location.cityName)
          .map((location) => location.city)
          .filter((city): city is string => !!city),
      )];
      const cityNames = new Map<string, string>();
      await Promise.all(cityIds.map(async (cityId) => {
        try {
          const name = await this.api.cityName(cityId);
          if (name) cityNames.set(cityId, name);
        } catch {
          /* City names are optional enrichment; the business can still load. */
        }
      }));
      const resolvedBusiness = {
        ...business,
        businessLocations: business.businessLocations.map((location) => ({
          ...location,
          // Keep the server-enriched name; only fall back to the client lookup
          // for older proxy responses that still contain a city ID.
          cityName: location.cityName || (location.city ? cityNames.get(location.city) : undefined),
        })),
      };
      this.business.set(resolvedBusiness);
      // Hero photography can load before the customer chooses fulfillment.
      // This does not select an order branch or create a cart.
      const heroBranch = resolvedBusiness.businessLocations.find(l => !l.deleted && l.published);
      if (heroBranch) void this.api.products(resolvedBusiness.id, heroBranch.id).then(products => {
        if (this.business()?.id === resolvedBusiness.id) this.heroProducts.set(products);
      }).catch(() => { /* The chosen branch catalog can still supply hero images. */ });
      if (this.deliveryAddress()?.deliveryAreaId) await this.useDelivery();
      else if (BUSINESS_CONFIG.retail && heroBranch) await this.select('pickup', heroBranch.id);
    } catch (e) {
      this.fail(e);
      if (!this.business()) this.brandTheme.unavailable();
    } finally {
      this.loading.set(false);
    }
  }
  async select(mode: 'delivery' | 'pickup', locationId: string) {
    if (this.busy()) return;
    this.mode.set(mode);
    if (mode === 'pickup') this.deliveryMapping.set(null);
    this.locationId.set(locationId);
    await this.loadPaymentTaxRules();
    this.cart.set(null);
    this.guestToken.set('');
    this.sessionToken.set('');
    this.products.set([]);
    this.popularProducts.set([]);
    this.popularError.set('');
    this.categories.set([]);
    this.catalogLoaded.set(false);
    this.preview.set(false);
    this.loading.set(true);
    this.error.set('');
    try {
      const b = this.business()!.id;
      // Sync is a best-effort maintenance call. It must never prevent a
      // customer from selecting a pickup/delivery location when the sync
      // endpoint is protected or temporarily unavailable.
      await this.syncCatalog(b, locationId).catch(() => undefined);
      const [products, categories] = await Promise.all([
        this.api.products(b, locationId),
        this.api.categories(b, locationId),
      ]);
      if (!Array.isArray(products) || !Array.isArray(categories))
        throw new Error('The catalog response format needs to be confirmed with the API team.');
      this.products.set(products);
      this.categories.set(categories);
      this.catalogLoaded.set(true);
      void this.loadPopular(b, locationId);
      let saved: string | undefined;
      try { saved = localStorage.getItem(this.storageKey() + ':guest') || undefined; } catch { /* Optional persistence. */ }
      const cart = await this.api.createCart(b, locationId, saved);
      if (!cart.cartId || !cart.guestToken)
        throw new Error('The cart response is missing its ID or guest token.');
      this.guestToken.set(cart.guestToken);
      this.cart.set(cart);
      try { localStorage.setItem(this.storageKey() + ':guest', cart.guestToken); } catch { /* Optional persistence. */ }
      try { this.sessionToken.set(sessionStorage.getItem(this.storageKey() + ':session') || ''); } catch { /* Guest checkout remains available. */ }
      if (this.sessionToken()) void this.restoreCustomer();
    } catch (e) {
      this.fail(e);
    } finally {
      this.loading.set(false);
    }
  }
  async add(product: Product, quantity: number, variant?: CatalogVariant) {
    if (this.preview()) {
      this.error.set('Design preview only. Connect the live catalog to add items.');
      return false;
    }
    if (this.busy() || !this.business() || !this.locationId()) return false;
    this.busy.set(true);
    this.error.set('');
    try {
      let cart = this.cart();
      if (!cart) {
        cart = await this.api.createCart(this.business()!.id, this.locationId());
        if (!cart.cartId || !cart.guestToken)
          throw new Error('Unable to start a new cart. Please try again.');
        this.cart.set(cart);
        this.guestToken.set(cart.guestToken);
        try {
          localStorage.setItem(this.storageKey() + ':guest', cart.guestToken);
        } catch {
          /* Optional persistence. */
        }
      }
      if (product.hasVariants && !variant) throw new Error('Choose a product option.');
      const option = variant ? product.variants?.find(v => v.ecommerceProductId === variant.ecommerceProductId) : undefined;
      if (variant && (!option || option.isAvailable === false))
        throw new Error('Choose an available product option.');
      const limit = option?.maxOrderQuantity ?? product.maxOrderQuantity;
      const id = option?.ecommerceProductId ?? product.id;
      const existing = cart.items.find(item => item.ecommerceProductId === id)?.quantity ?? 0;
      if (!Number.isInteger(quantity) || quantity < 1 || product.isAvailable === false || (limit != null && existing + quantity > limit))
        throw new Error('This quantity is unavailable.');
      await this.api.add(cart.cartId, this.guestToken(), id, quantity);
      this.cart.set(await this.api.cart(cart.cartId, this.guestToken()));
      return true;
    } catch (e) {
      this.fail(e);
      return false;
    } finally {
      this.busy.set(false);
    }
  }
  async refreshCatalog() {
    const business = this.business();
    const location = this.locationId();
    if (!business || !location) return;
    this.loading.set(true);
    this.error.set('');
    try {
      await this.syncCatalog(business.id, location).catch(() => undefined);
      const [products, categories] = await Promise.all([
        this.api.products(business.id, location),
        this.api.categories(business.id, location),
      ]);
      if (this.locationId() !== location) return;
      if (!Array.isArray(products) || !Array.isArray(categories))
        throw new Error('The catalog is unavailable. Please try again.');
      this.products.set(products);
      this.categories.set(categories);
      this.catalogLoaded.set(true);
      void this.loadPopular(business.id, location);
    } catch (e) {
      this.fail(e);
    } finally {
      this.loading.set(false);
    }
  }
  async remove(id: string) {
    const cart = this.cart();
    if (!cart || this.busy()) return;
    this.busy.set(true);
    try {
      await this.api.remove(cart.cartId, this.guestToken(), id);
      this.cart.set(await this.api.cart(cart.cartId, this.guestToken()));
      this.error.set('');
    } catch (e) {
      this.fail(e);
    } finally {
      this.busy.set(false);
    }
  }
  async clearCart() {
    const cart = this.cart();
    if (!cart || !cart.items.length || this.busy()) return;
    this.busy.set(true);
    try {
      for (const item of cart.items) {
        await this.api.remove(cart.cartId, this.guestToken(), item.id);
      }
      this.cart.set(await this.api.cart(cart.cartId, this.guestToken()));
      this.error.set('');
    } catch (e) {
      this.fail(e);
    } finally {
      this.busy.set(false);
    }
  }
  private async loadPopular(businessId: string, locationId: string) {
    try {
      const products = await this.api.popularProducts(businessId, locationId);
      if (this.locationId() === locationId && !this.preview()) {
        this.popularProducts.set(Array.isArray(products) ? products : []);
        this.popularError.set('');
      }
    } catch {
      if (this.locationId() === locationId)
        this.popularError.set('Popular items are temporarily unavailable.');
    }
  }
  saveSession(token: string) {
    this.sessionToken.set(token);
    this.customer.set(null);
    this.loyalty.set(null);
    this.loyaltyError.set('');
    try { sessionStorage.setItem(this.storageKey() + ':session', token); } catch { /* Keep this session in memory. */ }
  }
  async restoreCustomer() {
    const token = this.sessionToken();
    if (!token) return;
    try {
      this.customer.set(await this.api.customerMe(token));
    } catch {
      return;
    }
    try {
      this.loyaltyError.set('');
      this.loyalty.set(await this.api.loyaltySummary(token));
    } catch (e) {
      this.loyalty.set(null);
      this.loyaltyError.set(e instanceof HttpErrorResponse && e.status === 502
        ? 'Loyalty temporarily unavailable.'
        : 'Unable to load loyalty details right now.');
    }
  }
  completeOrder() {
    this.cart.set(null);
    this.guestToken.set('');
    try {
      localStorage.removeItem(this.storageKey() + ':guest');
    } catch {
      /* Optional persistence. */
    }
  }
  logout() {
    this.sessionToken.set('');
    this.customer.set(null);
    this.loyalty.set(null);
    this.loyaltyError.set('');
    try { sessionStorage.removeItem(this.storageKey() + ':session'); } catch { /* In-memory session is already cleared. */ }
  }
  fail(e: unknown) {
    this.error.set(
      apiMessage(e) ?? (e instanceof HttpErrorResponse
        ? e.status === 401
          ? 'Your session could not be verified. Please reconnect and try again.'
          : e.status === 0
            ? 'Unable to reach the service. Check the connection and API CORS configuration.'
            : 'We could not complete that request. Please try again.'
        : e instanceof Error
          ? e.message
          : 'Something went wrong. Please try again.'),
    );
  }
}
