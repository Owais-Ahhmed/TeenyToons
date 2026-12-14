var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __decorateClass = (decorators, target, key, kind) => {
  var result = kind > 1 ? void 0 : kind ? __getOwnPropDesc(target, key) : target;
  for (var i = decorators.length - 1, decorator; i >= 0; i--)
    if (decorator = decorators[i])
      result = (kind ? decorator(target, key, result) : decorator(result)) || result;
  if (kind && result) __defProp(target, key, result);
  return result;
};

// src/app/core/api/storefront-api.ts
import { inject, Injectable, signal } from "@angular/core";
import { HttpClient, HttpHeaders, HttpParams } from "@angular/common/http";
import { firstValueFrom, timeout } from "rxjs";

// src/environments/environment.ts
var environment = {
  apiBaseUrl: "https://grocery-pos-api.retale.tech/apigateway"
};

// src/app/config/business.config.ts
var BUSINESS_CONFIG = {
  shortCode: "TTN",
  retail: true,
  logo: "/branding/teeneytoons/logo.jpg",
  // Required for delivery until the backend provides delivery-area routing.
  deliveryLocationId: "",
  deliveryCharge: null
};

// src/app/features/checkout/checkout-request.ts
function buildCheckoutRequest(details, cartId, mode, location, deliveryArea) {
  if (!cartId) throw new Error("Your cart is unavailable. Please return to the menu.");
  if (mode === "pickup") {
    if (!location) throw new Error("Choose a pickup branch before placing your order.");
    return {
      cartId,
      orderType: "Pickup",
      customerName: details.customerName,
      customerMobile: details.customerMobile,
      ...details.customerEmail.trim() ? { customerEmail: details.customerEmail.trim() } : {},
      notes: details.notes,
      ...details.paymentMethod ? { paymentMethod: details.paymentMethod } : {},
      ...details.paymentMethod === "Card" ? { paymentTransactionNo: details.paymentTransactionNo ?? "CARD-778899" } : {}
    };
  }
  if (!deliveryArea?.id || !Number.isFinite(deliveryArea.deliveryCharges) || deliveryArea.deliveryCharges < 0)
    throw new Error("Choose a valid delivery area before placing your order.");
  if (deliveryArea.businessLocationId !== location?.id)
    throw new Error("The cart branch does not match the selected delivery area.");
  return {
    cartId,
    orderType: "Delivery",
    deliveryAreaId: deliveryArea.id,
    customerName: details.customerName,
    customerMobile: details.customerMobile,
    ...details.customerEmail.trim() ? { customerEmail: details.customerEmail.trim() } : {},
    deliveryAddress: details.deliveryAddress,
    notes: details.notes,
    ...details.paymentMethod ? { paymentMethod: details.paymentMethod } : {},
    ...details.paymentMethod === "Card" ? { paymentTransactionNo: details.paymentTransactionNo ?? "CARD-778899" } : {}
  };
}
function readPlacedOrder(response) {
  const value = response;
  const order = value?.order ?? value;
  if (!order || typeof order.orderNumber !== "string" || !order.orderNumber.trim())
    throw new Error(
      "Order confirmation is unavailable. Please contact the restaurant before retrying."
    );
  return order;
}

// src/app/core/models/tracking-contract.ts
function readTracking(response) {
  const value = response;
  const tracking = value?.tracking ?? value?.orderTracking ?? value?.order ?? value;
  if (!tracking || typeof tracking.orderNumber !== "string" || typeof tracking.orderStatus !== "string" || typeof tracking.paymentStatus !== "string" || typeof tracking.totalAmount !== "number" || !Number.isFinite(tracking.totalAmount))
    throw new Error("The tracking response is unavailable.");
  return tracking;
}

// src/app/core/api/storefront-api.ts
var StorefrontApi = class {
  http = inject(HttpClient);
  base = environment.apiBaseUrl;
  cartImages = signal({});
  imageKey(id) {
    return `ecommerce:${BUSINESS_CONFIG.shortCode}:image:${id}`;
  }
  rememberImage(id, image) {
    if (!image) return;
    this.cartImages.update((images) => ({ ...images, [id]: image }));
    try {
      sessionStorage.setItem(this.imageKey(id), image);
    } catch {
    }
  }
  savedImage(id) {
    if (this.cartImages()[id]) return this.cartImages()[id];
    try {
      return sessionStorage.getItem(this.imageKey(id)) || void 0;
    } catch {
      return void 0;
    }
  }
  business() {
    return firstValueFrom(
      this.http.get("/storefront-api/business", {
        params: { code: BUSINESS_CONFIG.shortCode }
      })
    );
  }
  scope(businessId, businessLocationId) {
    return new HttpParams().set("businessId", businessId).set("businessLocationId", businessLocationId);
  }
  get(path, params, headers) {
    return firstValueFrom(
      this.http.get(`${this.base}/ecommerceService/${path}`, { params, headers })
    );
  }
  post(path, body, headers) {
    return firstValueFrom(
      this.http.post(`${this.base}/ecommerceService/${path}`, body, { headers })
    );
  }
  async cityName(cityId) {
    if (!cityId) return "";
    const response = await firstValueFrom(
      this.http.post(`${this.base}/setupService/City/get-city-by-id`, { id: cityId })
    );
    const value = response;
    const nestedName = (candidate) => {
      if (!candidate || typeof candidate !== "object") return "";
      const item = candidate;
      return typeof item.name === "string" ? item.name : typeof item.cityName === "string" ? item.cityName : "";
    };
    return typeof value?.name === "string" ? value.name : typeof value?.cityName === "string" ? value.cityName : nestedName(value?.city) || nestedName(value?.data) || nestedName(value?.result);
  }
  guest(token) {
    return new HttpHeaders({ "X-Guest-Token": token });
  }
  async categories(b, l) {
    return (await this.get("EcommerceCatalog/categories", this.scope(b, l))).categories;
  }
  productRequests = /* @__PURE__ */ new Map();
  products(b, l) {
    const key = JSON.stringify([b, l]);
    const pending = this.productRequests.get(key);
    if (pending) return pending;
    const request = this.get("EcommerceCatalog/products", this.scope(b, l)).then((response) => response.products).finally(() => this.productRequests.delete(key));
    this.productRequests.set(key, request);
    return request;
  }
  syncProducts(businessId, businessLocationId, lastSyncDate) {
    return firstValueFrom(this.http.post("/storefront-api/sync-products", {
      businessId,
      businessLocationId,
      lastSyncDate
    }));
  }
  async popularProducts(b, l) {
    return (await this.get(
      "EcommerceCatalog/popular-products",
      this.scope(b, l).set("take", 12)
    )).products;
  }
  async deliveryAreas(businessId, cityName) {
    let params = new HttpParams().set("businessId", businessId);
    if (cityName) params = params.set("cityName", cityName);
    return (await this.get(
      "EcommerceDeliveryArea/available-areas",
      params
    )).deliveryAreas;
  }
  async resolveBranch(businessId, deliveryAreaId) {
    return (await this.get(
      "EcommerceDeliveryArea/resolve-branch",
      new HttpParams().set("businessId", businessId).set("deliveryAreaId", deliveryAreaId)
    )).deliveryArea;
  }
  async tracking(orderNumber, mobileNumber) {
    return readTracking(
      await firstValueFrom(this.http.post(
        `${this.base}/ecommerceService/EcommerceOrderTracking/get-status`,
        { orderNumber, mobileNumber }
      ).pipe(timeout(12e3)))
    );
  }
  async product(slug, b, l) {
    const response = await this.get(
      `EcommerceCatalog/product/${encodeURIComponent(slug)}`,
      this.scope(b, l)
    );
    const hasVariants = response.hasVariants ?? response.product.hasVariants ?? false;
    const variants = response.variants ?? response.product.variants ?? [];
    if (hasVariants && (!Array.isArray(variants) || !variants.length || variants.some((v) => !v.ecommerceProductId || !v.productVariantId || !v.name || !Number.isFinite(v.sellingPrice) || v.sellingPrice < 0)))
      throw new Error("Product options are unavailable. Please try again.");
    this.rememberImage(response.product.id, response.product.imageUrl);
    for (const variant of variants) this.rememberImage(variant.ecommerceProductId, variant.imageUrl || response.product.imageUrl);
    return { ...response.product, hasVariants, variants };
  }
  normalizeCart(response) {
    const cart = response.cart;
    const subtotal = cart.subTotal;
    const originalSubtotal = cart.originalSubtotal ?? cart.originalSubTotal;
    const discountAmount = cart.discountAmount ?? (typeof originalSubtotal === "number" && originalSubtotal > subtotal ? originalSubtotal - subtotal : 0);
    return {
      ...cart,
      subtotal,
      originalSubtotal,
      discountAmount,
      items: cart.items.map((item) => ({ ...item, imageUrl: item.imageUrl || this.savedImage(item.ecommerceProductId) }))
    };
  }
  async quotePromoCode(cartId, guestToken, promoCode) {
    return this.post(
      `EcommerceCart/${encodeURIComponent(cartId)}/quote-promo-code`,
      { promoCode },
      this.guest(guestToken)
    );
  }
  async createCart(businessId, businessLocationId, guestToken) {
    return this.normalizeCart(
      await this.post(
        "EcommerceCart/create-or-get",
        { businessId, businessLocationId, ...guestToken ? { guestToken } : {} }
      )
    );
  }
  async cart(id, token) {
    return this.normalizeCart(
      await this.get(
        `EcommerceCart/${id}`,
        void 0,
        this.guest(token)
      )
    );
  }
  add(id, token, ecommerceProductId, quantity) {
    return this.post(
      `EcommerceCart/${id}/items`,
      { ecommerceProductId, quantity },
      this.guest(token)
    );
  }
  remove(id, token, item) {
    return firstValueFrom(
      this.http.delete(`${this.base}/ecommerceService/EcommerceCart/${id}/items/${item}`, {
        headers: this.guest(token)
      })
    );
  }
  requestOtp(mobileNumber) {
    return this.post("EcommerceCustomer/request-otp", { mobileNumber });
  }
  verifyOtp(body) {
    return this.post("EcommerceCustomer/verify-otp", body);
  }
  async activePaymentTaxRules(businessId, businessLocationId) {
    const response = await this.get(
      "EcommercePaymentTaxRule/active",
      new HttpParams().set("businessId", businessId).set("businessLocationId", businessLocationId)
    );
    return Array.isArray(response) ? response : response.paymentTaxRules ?? [];
  }
  async customerMe(token) {
    const response = await this.get(
      "EcommerceCustomer/me",
      void 0,
      new HttpHeaders({ "X-Customer-Session": token })
    );
    return "customer" in response ? response.customer : response;
  }
  async loyaltySummary(token) {
    const response = await this.get(
      "EcommerceCustomer/loyalty-summary",
      void 0,
      new HttpHeaders({ "X-Customer-Session": token })
    );
    return "loyalty" in response ? response.loyalty : response;
  }
  async addresses(token) {
    const response = await this.get(
      "EcommerceCustomer/addresses",
      void 0,
      new HttpHeaders({ "X-Customer-Session": token })
    );
    return Array.isArray(response) ? response : response.addresses;
  }
  address(token, id) {
    return this.get(
      `EcommerceCustomer/addresses/${encodeURIComponent(id)}`,
      void 0,
      new HttpHeaders({ "X-Customer-Session": token })
    );
  }
  saveAddress(token, body) {
    return this.post(
      "EcommerceCustomer/addresses",
      body,
      new HttpHeaders({ "X-Customer-Session": token })
    );
  }
  updateAddress(token, id, body) {
    return firstValueFrom(this.http.put(
      `${this.base}/ecommerceService/EcommerceCustomer/addresses/${encodeURIComponent(id)}`,
      body,
      { headers: new HttpHeaders({ "X-Customer-Session": token }) }
    ));
  }
  setDefaultAddress(token, id) {
    return firstValueFrom(this.http.put(
      `${this.base}/ecommerceService/EcommerceCustomer/addresses/${encodeURIComponent(id)}/set-default`,
      {},
      { headers: new HttpHeaders({ "X-Customer-Session": token }) }
    ));
  }
  deleteAddress(token, id) {
    return firstValueFrom(this.http.delete(
      `${this.base}/ecommerceService/EcommerceCustomer/addresses/${encodeURIComponent(id)}`,
      { headers: new HttpHeaders({ "X-Customer-Session": token }) }
    ));
  }
  async orders(b, locationOrToken, maybeToken) {
    const locationId = maybeToken ? locationOrToken : "";
    const token = maybeToken ?? locationOrToken;
    let params = new HttpParams().set("businessId", b);
    if (locationId) params = params.set("businessLocationId", locationId);
    const response = await this.get(
      "EcommerceCustomer/my-orders",
      params,
      new HttpHeaders({ "X-Customer-Session": token })
    );
    return Array.isArray(response) ? response : response.orders;
  }
  order(number, token) {
    return this.get(
      `EcommerceOrder/by-order-number/${encodeURIComponent(number)}`,
      void 0,
      new HttpHeaders({ "X-Customer-Session": token })
    );
  }
  async checkout(body, guest, session) {
    let headers = this.guest(guest);
    if (session) headers = headers.set("X-Customer-Session", session);
    return readPlacedOrder(await this.post("EcommerceOrder/place-order", body, headers));
  }
  async checkoutRaw(body, guest, session) {
    let headers = this.guest(guest);
    if (session) headers = headers.set("X-Customer-Session", session);
    return this.post("EcommerceOrder/place-order", body, headers);
  }
  async promoCheckoutStatus(cartId, guest, session) {
    let headers = this.guest(guest);
    if (session) headers = headers.set("X-Customer-Session", session);
    return this.get(
      `EcommerceOrder/promo-checkout/${encodeURIComponent(cartId)}`,
      void 0,
      headers
    );
  }
};
StorefrontApi = __decorateClass([
  Injectable({ providedIn: "root" })
], StorefrontApi);

// src/app/core/api/api-message.ts
import { HttpErrorResponse } from "@angular/common/http";
function apiMessage(error) {
  if (!(error instanceof HttpErrorResponse) || typeof error.error !== "object" || !error.error) return;
  const value = error.error.message ?? error.error.Message;
  return typeof value === "string" && value.trim() ? value.trim().slice(0, 500) : void 0;
}

// src/app/core/state/storefront-store.ts
import { computed, inject as inject3, Injectable as Injectable3, signal as signal2 } from "@angular/core";
import { HttpErrorResponse as HttpErrorResponse2 } from "@angular/common/http";

// src/app/core/state/brand-theme.ts
import { DOCUMENT } from "@angular/common";
import { Injectable as Injectable2, inject as inject2 } from "@angular/core";

// src/app/core/models/brand-palette.ts
function hex(rgb) {
  return "#" + rgb.map(
    (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")
  ).join("");
}
function mix(a, b, t) {
  return a.map((v, i) => v * (1 - t) + b[i] * t);
}
function luminance(rgb) {
  return rgb.map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
}
function paletteFromPixels(pixels) {
  const buckets = /* @__PURE__ */ new Map();
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    if (pixels[i + 3] < 180) continue;
    const rgb = [pixels[i], pixels[i + 1], pixels[i + 2]];
    const max = Math.max(...rgb), min = Math.min(...rgb);
    if (min > 235) continue;
    const key = rgb.map((v) => Math.round(v / 32)).join(",");
    const entry = buckets.get(key) || { rgb, count: 0, score: 0 };
    entry.count++;
    entry.score += 1 + (max - min) / 90;
    buckets.set(key, entry);
  }
  const colors = [...buckets.values()].sort((a, b) => b.score - a.score);
  if (!colors.length) return null;
  let primary = colors[0].rgb;
  for (let i = 0; i < 20 && 1.05 / (luminance(primary) + 0.05) < 4.5; i++)
    primary = mix(primary, [0, 0, 0], 0.08);
  const secondary = colors.find(
    (c) => c.rgb.reduce((n, v, i) => n + Math.abs(v - colors[0].rgb[i]), 0) > 140
  )?.rgb;
  return {
    primary: hex(primary),
    dark: hex(mix(primary, [0, 0, 0], 0.38)),
    accent: hex(secondary || mix(colors[0].rgb, [255, 255, 255], 0.6)),
    surface: hex(mix(primary, [255, 255, 255], 0.96))
  };
}

// src/app/core/state/brand-theme.ts
var BrandTheme = class {
  ready() {
    this.document.documentElement.dataset["brandingReady"] = "true";
  }
  unavailable() {
    this.document.documentElement.dataset["brandingFailed"] = "true";
  }
  setBusiness(code) {
    if (this.document.documentElement.dataset["businessCode"] !== code) {
      this.reset();
      this.document.documentElement.dataset["businessCode"] = code;
    }
  }
  document = inject2(DOCUMENT);
  source = "";
  reset() {
    this.source = "";
    for (const key of ["primary", "dark", "accent", "surface"])
      this.document.documentElement.style.removeProperty("--auto-brand-" + key);
  }
  applyLogo(image, source) {
    if (source === this.source) return;
    try {
      const canvas = this.document.createElement("canvas");
      canvas.width = 48;
      canvas.height = 48;
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) return;
      context.drawImage(image, 0, 0, 48, 48);
      const palette = paletteFromPixels(context.getImageData(0, 0, 48, 48).data);
      if (!palette) return;
      this.source = source;
      for (const [key, color] of Object.entries(palette))
        this.document.documentElement.style.setProperty("--auto-brand-" + key, color);
    } catch {
    }
  }
};
BrandTheme = __decorateClass([
  Injectable2({ providedIn: "root" })
], BrandTheme);

// src/app/core/state/storefront-store.ts
var StorefrontStore = class {
  brandTheme = inject3(BrandTheme);
  api = inject3(StorefrontApi);
  business = signal2(null);
  locationId = signal2("");
  mode = signal2("delivery");
  products = signal2([]);
  heroProducts = signal2([]);
  categories = signal2([]);
  popularProducts = signal2([]);
  popularError = signal2("");
  deliveryMapping = signal2(null);
  paymentTaxRules = signal2([]);
  paymentTaxError = signal2("");
  deliveryCharge = computed(() => this.mode() === "pickup" ? 0 : this.deliveryMapping()?.deliveryCharges ?? null);
  orderTotal = computed(() => {
    const fee = this.deliveryCharge();
    return fee === null ? null : (this.cart()?.subtotal ?? 0) + fee;
  });
  catalogLoaded = signal2(false);
  cart = signal2(null);
  loading = signal2(false);
  busy = signal2(false);
  error = signal2("");
  preview = signal2(false);
  guestToken = signal2("");
  sessionToken = signal2("");
  customer = signal2(null);
  loyalty = signal2(null);
  loyaltyError = signal2("");
  deliveryAddress = signal2(null);
  syncStorageKey(locationId) {
    return `ecommerce:${BUSINESS_CONFIG.shortCode}:${locationId}:product-sync`;
  }
  readLastSyncDate(locationId) {
    try {
      const value = localStorage.getItem(this.syncStorageKey(locationId));
      return value && !Number.isNaN(Date.parse(value)) ? value : null;
    } catch {
      return null;
    }
  }
  async syncCatalog(businessId, locationId) {
    const response = await this.api.syncProducts(
      businessId,
      locationId,
      null
    );
    const returnedDate = response && typeof response === "object" && "lastSyncDate" in response && typeof response.lastSyncDate === "string" && !Number.isNaN(Date.parse(response.lastSyncDate)) ? response.lastSyncDate : (/* @__PURE__ */ new Date()).toISOString();
    try {
      localStorage.setItem(this.syncStorageKey(locationId), returnedDate);
    } catch {
    }
  }
  setDeliveryAddress(address) {
    this.preview.set(false);
    this.error.set("");
    this.deliveryAddress.set(address);
    this.mode.set("delivery");
    try {
      sessionStorage.setItem(
        `ecommerce:${BUSINESS_CONFIG.shortCode}:delivery`,
        JSON.stringify(address)
      );
    } catch {
    }
  }
  locations = computed(
    () => (this.business()?.businessLocations ?? []).filter((l) => l.published && !l.deleted)
  );
  paymentTaxRate(paymentMethod) {
    const rule = this.paymentTaxRules().find((item) => item.paymentMethod.toLowerCase() === paymentMethod.toLowerCase());
    return Number.isFinite(rule?.taxPercentage) ? Number(rule.taxPercentage) : null;
  }
  async loadPaymentTaxRules() {
    const business = this.business();
    const location = this.locationId();
    if (!business || !location) return;
    this.paymentTaxError.set("");
    try {
      this.paymentTaxRules.set(await this.api.activePaymentTaxRules(business.id, location));
    } catch {
      this.paymentTaxRules.set([]);
      this.paymentTaxError.set("Payment taxes are temporarily unavailable.");
    }
  }
  location = computed(() => this.locations().find((l) => l.id === this.locationId()));
  deliveryLocationId = computed(() => this.deliveryMapping()?.businessLocationId || "");
  async useDelivery(refresh = false) {
    const business = this.business();
    const areaId = this.deliveryAddress()?.deliveryAreaId;
    if (!business || !areaId) {
      this.error.set("Choose a delivery area before browsing the delivery menu.");
      return false;
    }
    this.loading.set(true);
    this.error.set("");
    try {
      const mapping = await this.api.resolveBranch(business.id, areaId);
      if (this.deliveryAddress()?.deliveryAreaId !== areaId) return false;
      if (!mapping || mapping.id !== areaId || !mapping.businessLocationId || !Number.isFinite(mapping.deliveryCharges) || mapping.deliveryCharges < 0)
        throw new Error("This delivery area is unavailable. Please select another area.");
      this.deliveryMapping.set(mapping);
      this.setDeliveryAddress({
        ...this.deliveryAddress(),
        area: mapping.areaName,
        city: mapping.cityName
      });
      const id = mapping.businessLocationId;
      if (this.locationId() === id && this.cart() && !this.preview()) {
        this.mode.set("delivery");
        if (refresh) await this.refreshCatalog();
        return true;
      }
      await this.select("delivery", id);
      return this.locationId() === id && !!this.cart();
    } catch (e) {
      this.deliveryMapping.set(null);
      this.locationId.set("");
      this.cart.set(null);
      this.products.set([]);
      this.popularProducts.set([]);
      this.categories.set([]);
      this.catalogLoaded.set(false);
      this.guestToken.set("");
      this.sessionToken.set("");
      this.fail(e);
      return false;
    } finally {
      this.loading.set(false);
    }
  }
  storageKey() {
    return `ecommerce:${BUSINESS_CONFIG.shortCode}:${this.locationId()}`;
  }
  async initialize() {
    try {
      const saved = sessionStorage.getItem(`ecommerce:${BUSINESS_CONFIG.shortCode}:delivery`);
      if (saved) {
        const address = JSON.parse(saved);
        if (typeof address.city === "string" && typeof address.area === "string" && typeof address.deliveryAreaId === "string" && !!address.deliveryAreaId && (address.lat === null || typeof address.lat === "number") && (address.lng === null || typeof address.lng === "number"))
          this.deliveryAddress.set(address);
      }
    } catch {
    }
    this.loading.set(true);
    this.error.set("");
    try {
      const business = await this.api.business();
      if (!business.published || business.deleted)
        throw new Error("This business is not accepting online orders.");
      const cityIds = [...new Set(
        business.businessLocations.filter((location) => !location.cityName).map((location) => location.city).filter((city) => !!city)
      )];
      const cityNames = /* @__PURE__ */ new Map();
      await Promise.all(cityIds.map(async (cityId) => {
        try {
          const name = await this.api.cityName(cityId);
          if (name) cityNames.set(cityId, name);
        } catch {
        }
      }));
      const resolvedBusiness = {
        ...business,
        businessLocations: business.businessLocations.map((location) => ({
          ...location,
          // Keep the server-enriched name; only fall back to the client lookup
          // for older proxy responses that still contain a city ID.
          cityName: location.cityName || (location.city ? cityNames.get(location.city) : void 0)
        }))
      };
      this.business.set(resolvedBusiness);
      const heroBranch = resolvedBusiness.businessLocations.find((l) => !l.deleted && l.published);
      if (heroBranch) void this.api.products(resolvedBusiness.id, heroBranch.id).then((products) => {
        if (this.business()?.id === resolvedBusiness.id) this.heroProducts.set(products);
      }).catch(() => {
      });
      if (this.deliveryAddress()?.deliveryAreaId) await this.useDelivery();
      else if (BUSINESS_CONFIG.retail && heroBranch) await this.select("pickup", heroBranch.id);
    } catch (e) {
      this.fail(e);
      if (!this.business()) this.brandTheme.unavailable();
    } finally {
      this.loading.set(false);
    }
  }
  async select(mode, locationId) {
    if (this.busy()) return;
    this.mode.set(mode);
    if (mode === "pickup") this.deliveryMapping.set(null);
    this.locationId.set(locationId);
    await this.loadPaymentTaxRules();
    this.cart.set(null);
    this.guestToken.set("");
    this.sessionToken.set("");
    this.products.set([]);
    this.popularProducts.set([]);
    this.popularError.set("");
    this.categories.set([]);
    this.catalogLoaded.set(false);
    this.preview.set(false);
    this.loading.set(true);
    this.error.set("");
    try {
      const b = this.business().id;
      await this.syncCatalog(b, locationId).catch(() => void 0);
      const [products, categories] = await Promise.all([
        this.api.products(b, locationId),
        this.api.categories(b, locationId)
      ]);
      if (!Array.isArray(products) || !Array.isArray(categories))
        throw new Error("The catalog response format needs to be confirmed with the API team.");
      this.products.set(products);
      this.categories.set(categories);
      this.catalogLoaded.set(true);
      void this.loadPopular(b, locationId);
      let saved;
      try {
        saved = localStorage.getItem(this.storageKey() + ":guest") || void 0;
      } catch {
      }
      const cart = await this.api.createCart(b, locationId, saved);
      if (!cart.cartId || !cart.guestToken)
        throw new Error("The cart response is missing its ID or guest token.");
      this.guestToken.set(cart.guestToken);
      this.cart.set(cart);
      try {
        localStorage.setItem(this.storageKey() + ":guest", cart.guestToken);
      } catch {
      }
      try {
        this.sessionToken.set(sessionStorage.getItem(this.storageKey() + ":session") || "");
      } catch {
      }
      if (this.sessionToken()) void this.restoreCustomer();
    } catch (e) {
      this.fail(e);
    } finally {
      this.loading.set(false);
    }
  }
  async add(product, quantity, variant) {
    if (this.preview()) {
      this.error.set("Design preview only. Connect the live catalog to add items.");
      return false;
    }
    if (this.busy() || !this.business() || !this.locationId()) return false;
    this.busy.set(true);
    this.error.set("");
    try {
      let cart = this.cart();
      if (!cart) {
        cart = await this.api.createCart(this.business().id, this.locationId());
        if (!cart.cartId || !cart.guestToken)
          throw new Error("Unable to start a new cart. Please try again.");
        this.cart.set(cart);
        this.guestToken.set(cart.guestToken);
        try {
          localStorage.setItem(this.storageKey() + ":guest", cart.guestToken);
        } catch {
        }
      }
      if (product.hasVariants && !variant) throw new Error("Choose a product option.");
      const option = variant ? product.variants?.find((v) => v.ecommerceProductId === variant.ecommerceProductId) : void 0;
      if (variant && (!option || option.isAvailable === false))
        throw new Error("Choose an available product option.");
      const limit = option?.maxOrderQuantity ?? product.maxOrderQuantity;
      const id = option?.ecommerceProductId ?? product.id;
      const existing = cart.items.find((item) => item.ecommerceProductId === id)?.quantity ?? 0;
      if (!Number.isInteger(quantity) || quantity < 1 || product.isAvailable === false || limit != null && existing + quantity > limit)
        throw new Error("This quantity is unavailable.");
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
    this.error.set("");
    try {
      await this.syncCatalog(business.id, location).catch(() => void 0);
      const [products, categories] = await Promise.all([
        this.api.products(business.id, location),
        this.api.categories(business.id, location)
      ]);
      if (this.locationId() !== location) return;
      if (!Array.isArray(products) || !Array.isArray(categories))
        throw new Error("The catalog is unavailable. Please try again.");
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
  async remove(id) {
    const cart = this.cart();
    if (!cart || this.busy()) return;
    this.busy.set(true);
    try {
      await this.api.remove(cart.cartId, this.guestToken(), id);
      this.cart.set(await this.api.cart(cart.cartId, this.guestToken()));
      this.error.set("");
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
      this.error.set("");
    } catch (e) {
      this.fail(e);
    } finally {
      this.busy.set(false);
    }
  }
  async loadPopular(businessId, locationId) {
    try {
      const products = await this.api.popularProducts(businessId, locationId);
      if (this.locationId() === locationId && !this.preview()) {
        this.popularProducts.set(Array.isArray(products) ? products : []);
        this.popularError.set("");
      }
    } catch {
      if (this.locationId() === locationId)
        this.popularError.set("Popular items are temporarily unavailable.");
    }
  }
  saveSession(token) {
    this.sessionToken.set(token);
    this.customer.set(null);
    this.loyalty.set(null);
    this.loyaltyError.set("");
    try {
      sessionStorage.setItem(this.storageKey() + ":session", token);
    } catch {
    }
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
      this.loyaltyError.set("");
      this.loyalty.set(await this.api.loyaltySummary(token));
    } catch (e) {
      this.loyalty.set(null);
      this.loyaltyError.set(e instanceof HttpErrorResponse2 && e.status === 502 ? "Loyalty temporarily unavailable." : "Unable to load loyalty details right now.");
    }
  }
  completeOrder() {
    this.cart.set(null);
    this.guestToken.set("");
    try {
      localStorage.removeItem(this.storageKey() + ":guest");
    } catch {
    }
  }
  logout() {
    this.sessionToken.set("");
    this.customer.set(null);
    this.loyalty.set(null);
    this.loyaltyError.set("");
    try {
      sessionStorage.removeItem(this.storageKey() + ":session");
    } catch {
    }
  }
  fail(e) {
    this.error.set(
      apiMessage(e) ?? (e instanceof HttpErrorResponse2 ? e.status === 401 ? "Your session could not be verified. Please reconnect and try again." : e.status === 0 ? "Unable to reach the service. Check the connection and API CORS configuration." : "We could not complete that request. Please try again." : e instanceof Error ? e.message : "Something went wrong. Please try again.")
    );
  }
};
StorefrontStore = __decorateClass([
  Injectable3({ providedIn: "root" })
], StorefrontStore);

// tests/client-test-exports.ts
import { FormControl, Validators as Validators3 } from "@angular/forms";

// src/app/features/tracking/recent-orders.ts
var ORDER_RETENTION_MS = 150 * 60 * 1e3;
var recentOrdersKey = (businessCode) => `ecommerce:${businessCode}:recent-orders`;
function readRecentOrders(code, now = Date.now()) {
  try {
    const key = recentOrdersKey(code);
    const raw = localStorage.getItem(key);
    const value = JSON.parse(raw || "[]");
    const orders = Array.isArray(value) ? value.filter((row) => !!row && typeof row.orderNumber === "string" && !!row.orderNumber.trim() && typeof row.expiresAt === "number" && Number.isFinite(row.expiresAt) && row.expiresAt > now && row.expiresAt <= now + ORDER_RETENTION_MS) : [];
    if (orders.length) {
      const cleaned = JSON.stringify(orders);
      if (cleaned !== raw) localStorage.setItem(key, cleaned);
    } else if (raw !== null) localStorage.removeItem(key);
    return orders;
  } catch {
    return [];
  }
}
function saveRecentOrder(code, orderNumber, now = Date.now()) {
  if (!orderNumber.trim()) return;
  try {
    const orders = readRecentOrders(code, now);
    if (orders.some((order) => order.orderNumber === orderNumber)) return;
    localStorage.setItem(recentOrdersKey(code), JSON.stringify([
      { orderNumber, expiresAt: now + ORDER_RETENTION_MS },
      ...orders
    ]));
  } catch {
  }
}

// src/app/features/checkout/checkout.ts
import { Component as Component4, computed as computed5, inject as inject7, signal as signal6 } from "@angular/core";
import { FormBuilder as FormBuilder2, ReactiveFormsModule as ReactiveFormsModule2, Validators as Validators2 } from "@angular/forms";
import { CurrencyPipe as CurrencyPipe2 } from "@angular/common";
import { HttpErrorResponse as HttpErrorResponse5 } from "@angular/common/http";

// src/app/features/tracking/order-tracking.ts
import { HubConnectionBuilder, HttpTransportType, LogLevel } from "@microsoft/signalr";

// src/app/core/api/tracking-error.ts
import { HttpErrorResponse as HttpErrorResponse3 } from "@angular/common/http";
import { TimeoutError } from "rxjs";
function trackingError(error) {
  if (error instanceof TimeoutError) return "Order tracking took too long. Please try again.";
  if (error instanceof HttpErrorResponse3) {
    if (error.status === 0) return "Unable to reach order tracking. Check your connection and try again.";
    if (error.status >= 500) return "The order tracking service is temporarily unavailable. Please try again later.";
    if (error.status === 429) return "Too many tracking requests. Please wait before trying again.";
    if (error.status === 404) return apiMessage(error) ?? "No order matched those details. Check the order number and checkout mobile number.";
    return apiMessage(error) ?? "The tracking request was rejected. Check your details and try again.";
  }
  return "The tracking service returned an unexpected response. Please try again later.";
}

// src/app/features/tracking/order-tracking.ts
import {
  afterNextRender,
  Component,
  computed as computed2,
  effect,
  inject as inject4,
  input,
  signal as signal3,
  viewChild
} from "@angular/core";
import { CurrencyPipe, DatePipe } from "@angular/common";
import { FormBuilder, ReactiveFormsModule, Validators } from "@angular/forms";
var OrderTracking = class {
  initialOrderNumber = input("");
  initialMobile = input("");
  autoStart = input(false);
  api = inject4(StorefrontApi);
  fb = inject4(FormBuilder);
  connection;
  trackedOrderId;
  sequence = 0;
  disposed = false;
  recentOrders = signal3([]);
  copyMessage = signal3("");
  expiryTimer;
  storageListener = (event) => {
    if (event.key === recentOrdersKey(BUSINESS_CONFIG.shortCode) || event.key === null) this.loadRecentOrders();
  };
  busy = signal3(false);
  error = signal3("");
  status = signal3(null);
  statusToast = signal3(null);
  toastElement = viewChild("toastElement");
  lastStatus;
  trackingKey = "";
  autoUpdating = signal3(false);
  connectionNotice = signal3("");
  form = this.fb.nonNullable.group({
    orderNumber: ["", Validators.required],
    mobileNumber: ["", [Validators.required, Validators.pattern(/^03[0-9]{9}$/)]]
  });
  steps = computed2(() => [
    "Pending",
    "Confirmed",
    "Processing",
    this.status()?.orderStatus === "Ready" ? "Ready" : "OutForDelivery",
    "Delivered"
  ]);
  stepIndex = computed2(() => this.steps().indexOf(this.status()?.orderStatus || ""));
  constructor() {
    effect(() => {
      const element = this.toastElement()?.nativeElement;
      if (element && this.statusToast() && !element.matches(":popover-open")) element.showPopover();
    });
    afterNextRender(() => {
      this.loadRecentOrders();
      window.addEventListener("storage", this.storageListener);
      this.form.patchValue({
        orderNumber: this.initialOrderNumber() || this.recentOrders()[0]?.orderNumber || "",
        mobileNumber: this.initialMobile()
      });
      if (this.autoStart() && this.form.valid) void this.track();
    });
  }
  statusLabel(status) {
    return status.replace(/([a-z])([A-Z])/g, "$1 $2");
  }
  loadRecentOrders() {
    clearTimeout(this.expiryTimer);
    const orders = readRecentOrders(BUSINESS_CONFIG.shortCode);
    this.recentOrders.set(orders);
    if (orders.length) this.expiryTimer = setTimeout(
      () => this.loadRecentOrders(),
      Math.max(1, Math.min(...orders.map((order) => order.expiresAt)) - Date.now())
    );
  }
  selectRecentOrder(orderNumber) {
    this.form.controls.orderNumber.setValue(orderNumber);
    this.copyMessage.set("");
  }
  async copyOrderNumber() {
    const orderNumber = this.form.controls.orderNumber.value.trim();
    if (!orderNumber) return;
    try {
      await navigator.clipboard.writeText(orderNumber);
      if (!this.disposed) this.copyMessage.set("Order number copied.");
    } catch {
      if (!this.disposed) this.copyMessage.set("Unable to copy. Select the order number above to copy it manually.");
    }
  }
  async track() {
    this.form.markAllAsTouched();
    if (this.disposed || this.form.invalid || this.busy()) return;
    const sequence = ++this.sequence;
    const values = this.form.getRawValue();
    const key = JSON.stringify([values.orderNumber.trim().toUpperCase(), values.mobileNumber.trim()]);
    if (key !== this.trackingKey) {
      this.lastStatus = void 0;
      this.statusToast.set(null);
      this.trackingKey = key;
    }
    this.busy.set(true);
    const previous = this.connection;
    this.connection = void 0;
    this.autoUpdating.set(false);
    const previousOrderId = this.trackedOrderId;
    this.trackedOrderId = void 0;
    if (previous) await this.stopConnection(previous, previousOrderId);
    if (this.disposed || sequence !== this.sequence) return;
    this.error.set("");
    this.connectionNotice.set("");
    const { orderNumber, mobileNumber } = this.form.getRawValue();
    const credentials = { orderNumber: orderNumber.trim(), mobileNumber: mobileNumber.trim() };
    this.status.set(null);
    try {
      const status = await this.api.tracking(credentials.orderNumber, credentials.mobileNumber);
      if (this.disposed || sequence !== this.sequence) return;
      this.acceptStatus(status);
      await this.connect(sequence, status.orderNumber, credentials.mobileNumber);
    } catch (error) {
      if (!this.disposed && sequence === this.sequence) this.error.set(trackingError(error));
    } finally {
      if (!this.disposed && sequence === this.sequence) this.busy.set(false);
    }
  }
  acceptStatus(update) {
    if (this.lastStatus && this.lastStatus.orderNumber.toUpperCase() === update.orderNumber.toUpperCase() && this.lastStatus.orderStatus !== update.orderStatus) this.statusToast.set(update);
    this.lastStatus = update;
    this.status.set(update);
  }
  async connect(sequence, orderNumber, mobileNumber) {
    const connection = new HubConnectionBuilder().withUrl(`${environment.apiBaseUrl}/ecommerceService/ecommerce-order-hub`, {
      transport: HttpTransportType.LongPolling,
      withCredentials: false
    }).configureLogging(LogLevel.None).withAutomaticReconnect([0, 2e3, 1e4, 3e4]).build();
    this.connection = connection;
    this.trackedOrderId = this.status()?.orderId;
    const current = () => !this.disposed && sequence === this.sequence && this.connection === connection;
    const join = () => connection.invoke("TrackOrder", orderNumber, mobileNumber);
    connection.on("OrderTrackingUpdated", (payload) => {
      if (!current()) return;
      try {
        const update = readTracking(payload);
        if (update.orderNumber.toUpperCase() !== orderNumber.toUpperCase()) return;
        this.acceptStatus(update);
        this.trackedOrderId = update.orderId ?? this.trackedOrderId;
      } catch {
      }
    });
    connection.onreconnecting(() => {
      if (!current()) return;
      this.autoUpdating.set(false);
      this.connectionNotice.set("Reconnecting to live updates\u2026");
    });
    connection.onreconnected(async () => {
      if (!current()) return;
      try {
        await join();
        if (current()) {
          this.autoUpdating.set(true);
          this.connectionNotice.set("");
        }
      } catch {
        if (current()) this.connectionNotice.set("Could not reconnect. Use Refresh tracking.");
      }
    });
    connection.onclose(() => {
      if (!current()) return;
      this.autoUpdating.set(false);
      this.connectionNotice.set("Live updates stopped. Use Refresh tracking.");
    });
    try {
      await connection.start();
      if (!current()) {
        await connection.stop();
        return;
      }
      await join();
      if (current()) {
        this.autoUpdating.set(true);
        this.connectionNotice.set("");
      }
    } catch {
      await connection.stop().catch(() => {
      });
      if (current()) {
        this.autoUpdating.set(false);
        this.connectionNotice.set("Live updates are unavailable. Use Refresh tracking.");
      }
    }
  }
  async stopConnection(connection, orderId) {
    try {
      if (orderId && connection.state === "Connected") await connection.invoke("StopTrackingOrder", orderId);
    } catch {
    } finally {
      await connection.stop().catch(() => {
      });
    }
  }
  ngOnDestroy() {
    clearTimeout(this.expiryTimer);
    window.removeEventListener("storage", this.storageListener);
    this.disposed = true;
    this.sequence++;
    this.autoUpdating.set(false);
    const connection = this.connection;
    this.connection = void 0;
    if (connection) void this.stopConnection(connection, this.trackedOrderId);
  }
};
OrderTracking = __decorateClass([
  Component({
    selector: "app-order-tracking",
    imports: [ReactiveFormsModule, CurrencyPipe, DatePipe],
    template: `
    @if (statusToast(); as toast) {
      <div #toastElement popover="manual" class="order-status-toast" role="status" aria-live="polite" aria-atomic="true">
        <div><strong>Order {{ toast.orderNumber }}</strong><p>Status changed to {{ statusLabel(toast.orderStatus) }}</p></div>
        <button type="button" aria-label="Dismiss order status notification" (click)="statusToast.set(null)">\xD7</button>
      </div>
    }
    <p class="muted">Use your order number and the mobile number entered at checkout.</p>
    @if (recentOrders().length) {
      <section class="recent-orders" aria-label="Recently placed orders">
        <p>Your recent orders \xB7 saved for 150 minutes after checkout</p>
        @for (recent of recentOrders(); track recent.orderNumber) {
          <button type="button" class="text-button" (click)="selectRecentOrder(recent.orderNumber)">{{ recent.orderNumber }}</button>
        }
      </section>
    }
    <form [formGroup]="form" (ngSubmit)="track()">
      <label class="field"
        >Order number<input
          formControlName="orderNumber"
          autocomplete="off"
          placeholder="WEB-\u2026" /></label
      ><button type="button" class="text-button copy-order-number" [disabled]="!form.controls.orderNumber.value.trim()" (click)="copyOrderNumber()">Copy order number</button>
      <span class="muted" role="status">{{ copyMessage() }}</span>
      <label class="field"
        >Checkout mobile number<input
          type="tel"
            inputmode="numeric"
            minlength="11"
            maxlength="11"
            pattern="03[0-9]{9}"
            [attr.aria-invalid]="form.controls.mobileNumber.touched && form.controls.mobileNumber.invalid"
          formControlName="mobileNumber"
          autocomplete="tel"
          placeholder="03001234567" /></label
      >@if (form.controls.mobileNumber.touched && form.controls.mobileNumber.invalid) {
          <p class="form-error" role="alert">Enter an 11-digit mobile number starting with 03 (e.g. 03001234567).</p>
        }
      <button class="primary full" type="submit" [disabled]="busy()">
        {{ busy() ? 'Checking order\u2026' : status() ? 'Refresh tracking' : 'Track order \u2197' }}
      </button>
    </form>
    @if (error()) {
      <p class="form-error" role="alert">{{ error() }}</p>
    }
    @if (status(); as order) {
      <section class="tracking-result" aria-live="polite">
        <div class="total-row">
          <strong>{{ order.orderNumber }}</strong
          ><span class="tracking-connection">{{
            autoUpdating() ? '\u25CF Live updates' : 'Current status'
          }}</span>
        </div>
        <h3>{{ statusLabel(order.orderStatus) }}</h3>
        @if (order.orderStatus === 'Cancelled' || order.orderStatus === 'Rejected') {
          <p class="notice">Please contact the restaurant for assistance with this order.</p>
        } @else {
          <ol class="tracking-steps">
            @for (step of steps(); track step; let i = $index) {
              <li
                [class.completed]="i < stepIndex()"
                [class.latest]="i === stepIndex()"
                [attr.aria-current]="i === stepIndex() ? 'step' : null"
              >
                @if (i < stepIndex()) { <span class="tracking-step-check" aria-hidden="true">\u2713</span> }
                <span>{{ statusLabel(step) }}</span>
              </li>
            }
          </ol>
        }
        <div class="total-row">
          <span>Payment</span><strong>{{ order.paymentStatus }}</strong>
        </div>
        <div class="total-row">
          <span>Order total</span
          ><strong>{{ order.totalAmount | currency: 'PKR' : 'Rs. ' : '1.0-2' }}</strong>
        </div>
        @if (order.riderName) { <p>Rider: {{ order.riderName }}</p> }
        @if (order.dispatchedAt) { <p>Dispatched {{ order.dispatchedAt | date: 'medium' }}</p> }
        @if (order.deliveredAt) { <p>Delivered {{ order.deliveredAt | date: 'medium' }}</p> }
        @if (order.lastUpdatedAt) {
          <p class="muted">Updated {{ order.lastUpdatedAt | date: 'medium' }}</p>
        }
        @if (connectionNotice()) {
          <p class="muted">{{ connectionNotice() }}</p>
        }
      </section>
    }
  `
  })
], OrderTracking);

// src/app/shared/components/theme-select.ts
import {
  Component as Component2,
  DestroyRef,
  ElementRef as ElementRef2,
  computed as computed3,
  inject as inject5,
  input as input2,
  output,
  signal as signal4
} from "@angular/core";
import { gsap } from "gsap";
var selectId = 0;
var ThemeSelect = class {
  label = input2("Select an option");
  value = input2("");
  options = input2.required();
  placeholder = input2("Select an option");
  valueChange = output();
  open = signal4(false);
  search = signal4("");
  active = signal4(0);
  id = `theme-select-${++selectId}`;
  filtered = computed3(
    () => this.options().filter((o) => o.label.toLowerCase().includes(this.search().toLowerCase()))
  );
  selectedLabel = computed3(
    () => this.options().find((o) => o.value === this.value())?.label || this.placeholder()
  );
  host = inject5(ElementRef2);
  destroy = inject5(DestroyRef);
  frame = 0;
  constructor() {
    const outside = (e) => {
      if (e.target instanceof Node && !this.host.nativeElement.contains(e.target)) this.close();
    };
    this.host.nativeElement.ownerDocument.addEventListener("pointerdown", outside);
    this.destroy.onDestroy(() => {
      cancelAnimationFrame(this.frame);
      this.host.nativeElement.ownerDocument.removeEventListener("pointerdown", outside);
      gsap.killTweensOf(this.host.nativeElement.querySelector(".select-menu"));
    });
  }
  toggle() {
    if (this.open()) {
      this.close();
      return;
    }
    this.search.set("");
    this.active.set(
      Math.max(
        0,
        this.options().findIndex((o) => o.value === this.value())
      )
    );
    this.open.set(true);
    this.frame = requestAnimationFrame(() => {
      const menu = this.host.nativeElement.querySelector(".select-menu");
      if (menu && !matchMedia("(prefers-reduced-motion: reduce)").matches)
        gsap.from(menu, {
          opacity: 0,
          y: -5,
          duration: 0.18,
          ease: "power2.out",
          clearProps: "all"
        });
      this.scroll();
    });
  }
  close() {
    cancelAnimationFrame(this.frame);
    this.open.set(false);
  }
  choose(value) {
    this.valueChange.emit(value);
    this.close();
    this.host.nativeElement.querySelector(".select-trigger")?.focus();
  }
  filter(event) {
    this.search.set(event.target.value);
    this.active.set(0);
  }
  key(event) {
    if (event.key === "Escape" && this.open()) {
      event.preventDefault();
      event.stopPropagation();
      this.close();
      this.host.nativeElement.querySelector(".select-trigger")?.focus();
      return;
    }
    if (event.key === "Tab") {
      if (!event.shiftKey && this.open() && event.target instanceof HTMLButtonElement) return;
      this.close();
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!this.open()) {
        this.toggle();
        return;
      }
      const length = this.filtered().length;
      if (length)
        this.active.set((this.active() + (event.key === "ArrowDown" ? 1 : -1) + length) % length);
      this.scroll();
    } else if ((event.key === "Enter" || event.key === " ") && this.open() && !(event.key === " " && event.target instanceof HTMLInputElement)) {
      event.preventDefault();
      const option = this.filtered()[this.active()];
      if (option) this.choose(option.value);
    }
  }
  scroll() {
    this.host.nativeElement.querySelector(`#${this.id}-${this.active()}`)?.scrollIntoView({ block: "nearest" });
  }
};
ThemeSelect = __decorateClass([
  Component2({
    selector: "app-theme-select",
    template: ` <div class="theme-select field">
    <span [id]="id + '-label'">{{ label() }}</span>
    <button
      type="button"
      class="select-trigger"
      role="combobox"
      aria-haspopup="listbox"
      [attr.aria-labelledby]="id + '-label'"
      [attr.aria-expanded]="open()"
      [attr.aria-controls]="open() ? id : null"
      [attr.aria-activedescendant]="open() && filtered().length ? id + '-' + active() : null"
      (click)="toggle()"
      (keydown)="key($event)"
    >
      <span [class.select-placeholder]="!value()">{{ selectedLabel() }}</span
      ><svg
        [class.turned]="open()"
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="m6 9 6 6 6-6"
          stroke="currentColor"
          stroke-width="1.7"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
    </button>
    @if (open()) {
      <div class="select-menu">
        <input
          class="select-search"
          aria-label="Filter options"
          placeholder="Search\u2026"
          [value]="search()"
          (input)="filter($event)"
          (keydown)="key($event)"
        />
        <div class="select-options" role="listbox" [id]="id" [attr.aria-labelledby]="id + '-label'">
          @for (option of filtered(); track option.value; let i = $index) {
            <button
              type="button"
              role="option"
              tabindex="-1"
              [id]="id + '-' + i"
              [attr.aria-selected]="option.value === value()"
              [class.highlighted]="active() === i"
              (mouseenter)="active.set(i)"
              (click)="choose(option.value)"
            >
              <span>{{ option.label }}</span>
              @if (option.value === value()) {
                <span class="select-check" aria-hidden="true">\u2713</span>
              }
            </button>
          } @empty {
            <p class="select-empty">No matching options</p>
          }
        </div>
      </div>
    }
  </div>`
  })
], ThemeSelect);

// src/app/features/fulfillment/delivery-location.ts
import { afterNextRender as afterNextRender2, Component as Component3, DestroyRef as DestroyRef2, computed as computed4, effect as effect2, inject as inject6, input as input3, output as output2, signal as signal5 } from "@angular/core";
import { isPlatformBrowser } from "@angular/common";
import { PLATFORM_ID } from "@angular/core";
import { HttpClient as HttpClient2, HttpErrorResponse as HttpErrorResponse4 } from "@angular/common/http";
import { firstValueFrom as firstValueFrom2 } from "rxjs";
var DeliveryLocation = class {
  businessId = input3("");
  locations = input3([]);
  initial = input3(null);
  /** Checkout can persist as soon as an API-backed delivery area is chosen. */
  autoSave = input3(false);
  selected = output2();
  api = inject6(StorefrontApi);
  http = inject6(HttpClient2);
  platform = inject6(PLATFORM_ID);
  destroy = inject6(DestroyRef2);
  allAreas = signal5([]);
  areasLoading = signal5(false);
  areasError = signal5("");
  city = signal5("");
  branchId = signal5("");
  areaId = signal5("");
  locating = signal5(false);
  busy = signal5(false);
  confirmed = signal5(false);
  error = signal5("");
  // The business endpoint may return city IDs while the delivery-area endpoint
  // already returns the public city names. Use both sources so the selector is
  // still usable when city-name enrichment is unavailable.
  cityOptions = computed4(() => Array.from(new Set([
    ...this.locations().map((location) => location.cityName?.trim()),
    ...this.allAreas().map((area) => area.cityName?.trim())
  ].filter((city) => !!city))).sort().map((name) => ({ value: name, label: name })));
  areas = computed4(() => this.allAreas().filter((area) => area.cityName.toLowerCase() === this.city().toLowerCase() && (!this.branchId() || area.businessLocationId === this.branchId())));
  branchOptions = computed4(() => this.locations().filter((location) => location.cityName?.toLowerCase() === this.city().toLowerCase()).map((location) => ({ value: location.id, label: location.name })).sort((a, b) => a.label.localeCompare(b.label)));
  areaOptions = computed4(() => this.areas().map((area) => ({ value: area.id, label: `${area.areaName} \u2014 Rs. ${area.deliveryCharges}` })));
  chosen = computed4(() => this.areas().find((area) => area.id === this.areaId()));
  disposed = false;
  sequence = 0;
  areaSequence = 0;
  currentLat = null;
  currentLng = null;
  constructor() {
    effect2(() => {
      const id = this.businessId();
      const initialCity = this.locations().find((location) => !!location.cityName)?.cityName || "";
      if (isPlatformBrowser(this.platform) && id) void this.loadAreas(id, initialCity);
    });
    afterNextRender2(() => {
      const saved = this.initial();
      if (saved) {
        this.currentLat = saved.lat;
        this.currentLng = saved.lng;
        this.confirmed.set(saved.pinConfirmed === true);
      }
    });
    this.destroy.onDestroy(() => {
      this.disposed = true;
      this.sequence++;
      this.areaSequence++;
    });
  }
  async loadAreas(id, requestedCity = "") {
    if (!id) return void 0;
    const seq = ++this.areaSequence;
    this.areasLoading.set(true);
    this.areasError.set("");
    try {
      const areas = await this.api.deliveryAreas(id, requestedCity || void 0);
      if (this.disposed || seq !== this.areaSequence) return;
      if (!Array.isArray(areas)) throw new Error();
      this.allAreas.set(areas);
      const saved = this.initial();
      const restored = areas.find((area) => area.id === saved?.deliveryAreaId);
      const savedCity = restored?.cityName || saved?.city || "";
      const businessCity = this.locations().find((location) => location.cityName?.toLowerCase() === savedCity.toLowerCase())?.cityName;
      const areaCity = areas.find((area) => !!area.cityName)?.cityName || "";
      this.city.set(requestedCity || businessCity || areaCity || this.locations().find((location) => !!location.cityName)?.cityName || "");
      this.selectBranch(restored?.businessLocationId);
      this.areaId.set(restored?.id || "");
      return areas;
    } catch {
      if (seq === this.areaSequence) this.areasError.set("We could not load delivery areas. Please try again.");
      return void 0;
    } finally {
      if (seq === this.areaSequence) this.areasLoading.set(false);
    }
  }
  changeCity(city) {
    this.city.set(city);
    this.selectBranch();
    this.areaId.set("");
    this.error.set("");
    void this.loadAreas(this.businessId(), city);
  }
  changeBranch(branchId) {
    this.branchId.set(branchId);
    const matching = this.areas();
    this.selectArea(matching.length === 1 ? matching[0].id : "");
    this.error.set("");
  }
  selectArea(areaId) {
    this.areaId.set(areaId);
    this.error.set("");
    if (this.autoSave() && areaId) queueMicrotask(() => this.save());
  }
  selectBranch(preferred = "") {
    const ids = this.branchOptions().map((option) => option.value);
    this.branchId.set(ids.length === 1 ? ids[0] : ids.includes(preferred) ? preferred : "");
  }
  normalizeLocationText(value) {
    return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
  }
  locationMatch(left, right) {
    const a = this.normalizeLocationText(left);
    const b = this.normalizeLocationText(right);
    return !!a && !!b && (a === b || a.includes(b) || b.includes(a));
  }
  locate() {
    if (!navigator.geolocation) {
      this.error.set("Location is unavailable. Choose your city manually.");
      return;
    }
    this.locating.set(true);
    this.error.set("");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (!this.disposed) {
          this.locating.set(false);
          void this.resolveCurrentLocation(position.coords.latitude, position.coords.longitude);
        }
      },
      () => {
        if (!this.disposed) {
          this.locating.set(false);
          this.error.set("Location permission was denied or unavailable. Choose your city manually.");
        }
      },
      { enableHighAccuracy: true, timeout: 12e3, maximumAge: 0 }
    );
  }
  async resolveCurrentLocation(lat, lng) {
    if (this.busy() || this.locating()) return;
    this.busy.set(true);
    this.error.set("");
    const seq = ++this.sequence;
    try {
      const result = await firstValueFrom2(this.http.post("/storefront-api/reverse-location", { lat, lng }));
      if (seq !== this.sequence || this.disposed) return;
      const returnedCity = this.normalizeLocationText(result.city);
      const supportedCities = Array.from(/* @__PURE__ */ new Set([
        ...this.locations().map((location) => location.cityName).filter((value) => !!value),
        ...this.allAreas().map((area) => area.cityName).filter((value) => !!value)
      ]));
      const city = supportedCities.find((candidate) => this.locationMatch(candidate, result.city));
      if (!city) {
        this.city.set("");
        this.branchId.set("");
        this.areaId.set("");
        this.confirmed.set(false);
        this.error.set(`We do not deliver to ${result.city.trim() || "your current city"}. Please choose a supported city.`);
        return;
      }
      const areas = await this.loadAreas(this.businessId(), city);
      if (seq !== this.sequence || this.disposed) return;
      const cityAreas = (areas ?? []).filter((area) => this.locationMatch(area.cityName, city));
      const matched = cityAreas.find((area) => this.locationMatch(area.areaName, result.area)) ?? (cityAreas.length === 1 ? cityAreas[0] : void 0);
      this.city.set(city);
      this.selectBranch(matched?.businessLocationId);
      this.areaId.set(matched?.id || "");
      this.currentLat = lat;
      this.currentLng = lng;
      this.confirmed.set(true);
      if (this.autoSave() && matched) queueMicrotask(() => this.save());
      if (!matched) this.error.set("We found your city. Please choose the delivery area.");
    } catch (e) {
      if (seq !== this.sequence || this.disposed) return;
      this.error.set(e instanceof HttpErrorResponse4 && e.status === 422 ? "Please choose a location in Pakistan." : "We could not identify your current location. Choose your city manually.");
      this.confirmed.set(false);
    } finally {
      if (!this.disposed) this.busy.set(false);
    }
  }
  save() {
    const area = this.chosen();
    if (!area || this.busy() || this.locating() || this.areasLoading()) return;
    this.selected.emit({ deliveryAreaId: area.id, lat: this.confirmed() ? this.currentLat : null, lng: this.confirmed() ? this.currentLng : null, pinConfirmed: this.confirmed(), city: area.cityName, area: area.areaName });
  }
};
DeliveryLocation = __decorateClass([
  Component3({
    selector: "app-delivery-location",
    imports: [ThemeSelect],
    template: `
    <p class="muted fulfillment-prompt">Please select your location</p>
    <div class="current-location-wrap">
      <button class="current-location-button" type="button" (click)="locate()" [disabled]="locating() || busy()">
        <span class="current-location-icon" aria-hidden="true">\u2316</span>
        {{ locating() ? 'Finding your location\u2026' : 'Use Current Location' }}
      </button>
    </div>
    @if (error()) { <p role="alert" class="form-error">{{ error() }}</p> }
    @if (areasLoading()) { <p role="status" class="muted">Loading delivery areas\u2026</p> }
    @if (areasError()) {
      <p role="alert" class="form-error">{{ areasError() }}</p>
      <button type="button" class="text-button" (click)="loadAreas(businessId(), city())">Retry delivery areas</button>
    }
    <app-theme-select label="City" [value]="city()" [options]="cityOptions()" placeholder="Choose a city" (valueChange)="changeCity($event)" />
    @if (!cityOptions().length && !areasLoading()) { <p class="notice">No delivery cities are configured for this business yet.</p> }
    @if (branchOptions().length > 1) {
      <app-theme-select label="Delivery branch" [value]="branchId()" [options]="branchOptions()" placeholder="Choose a delivery branch" (valueChange)="changeBranch($event)" />
    }
    <app-theme-select label="Delivery area" [value]="areaId()" [options]="areaOptions()" placeholder="Choose a delivery area" (valueChange)="selectArea($event)" />
    @if (!areasLoading() && !areasError() && city() && !areas().length) { <p class="notice">No delivery areas are available for this city. Choose another city or use pickup.</p> }
    @if (chosen(); as area) {
      <section class="pickup-summary"><small>DELIVERED BY</small><strong>{{ area.branchName }}</strong><p>{{ area.areaName }}, {{ area.cityName }}</p><p>Delivery charge: Rs. {{ area.deliveryCharges }}</p></section>
    }
    @if (!autoSave()) { <button class="primary full" type="button" (click)="save()" [disabled]="!chosen() || busy() || locating() || areasLoading()">Save delivery location \u2197</button> }
  `
  })
], DeliveryLocation);

// src/app/features/checkout/checkout.ts
var Checkout = class {
  store = inject7(StorefrontStore);
  BUSINESS_CONFIG = BUSINESS_CONFIG;
  fb = inject7(FormBuilder2);
  pickup = this.store.mode() === "pickup";
  pickupOptions = computed5(() => this.store.locations().map((location) => ({
    value: location.id,
    label: `${location.name} \u2014 ${location.address}`
  })));
  locationChanging = signal6(false);
  deliveryCharge = computed5(
    () => this.pickup ? 0 : this.store.deliveryMapping()?.deliveryCharges ?? null
  );
  originalSubtotal() {
    const cart = this.store.cart();
    return cart?.originalSubtotal ?? cart?.subtotal ?? 0;
  }
  discountAmount() {
    const cart = this.store.cart();
    return cart?.discountAmount ?? Math.max(0, this.originalSubtotal() - (cart?.subtotal ?? 0));
  }
  paymentTaxRate() {
    const method = this.form.controls.paymentMethod.value;
    return this.store.paymentTaxRate(method === "card" ? "Card" : "Cash");
  }
  paymentTaxAmount() {
    const rate = this.paymentTaxRate();
    const taxableSubtotal = this.promoQuote()?.originalSubTotal ?? this.originalSubtotal();
    return rate === null ? 0 : taxableSubtotal * rate / 100;
  }
  taxNote() {
    return this.form.controls.paymentMethod.value === "card" ? "*Pay online & enjoy the card tax rate." : "*Cash payment tax applies.";
  }
  payableTotal() {
    const base = this.promoQuote()?.subTotal ?? this.store.cart()?.subtotal ?? null;
    const fee = this.deliveryCharge();
    return base === null || fee === null ? null : base + fee + this.paymentTaxAmount();
  }
  busy = signal6(false);
  uncertain = signal6(false);
  error = signal6("");
  promoError = signal6("");
  promoQuote = signal6(null);
  promoPending = signal6(false);
  promoStatusRetry = signal6(false);
  order = signal6(null);
  form = this.fb.nonNullable.group({
    customerName: ["", [Validators2.required, Validators2.pattern(/\S/)]],
    customerMobile: ["", [Validators2.required, Validators2.pattern(/^03[0-9]{9}$/)]],
    customerEmail: ["", Validators2.email],
    deliveryAddress: ["", this.pickup ? [] : [Validators2.required, Validators2.pattern(/\S/)]],
    area: [this.store.deliveryAddress()?.area || "", this.pickup ? [] : [Validators2.required]],
    city: [this.store.deliveryAddress()?.city || "", this.pickup ? [] : [Validators2.required]],
    notes: [""],
    changeRequest: [""],
    promoCode: [""],
    paymentMethod: [this.pickup ? "pay-at-pickup" : "cod", [Validators2.required, Validators2.pattern(this.pickup ? /^(pay-at-pickup|card)$/ : /^(cod|card)$/)]]
  });
  cartSnapshot() {
    return (this.store.cart()?.items ?? []).map((item) => ({
      item,
      product: this.store.products().find(
        (product) => product.id === item.ecommerceProductId || product.variants?.some((variant) => variant.ecommerceProductId === item.ecommerceProductId)
      )
    }));
  }
  async restoreCart(snapshot) {
    for (const { item, product } of snapshot) {
      if (!product) continue;
      const variant = product.variants?.find((option) => option.ecommerceProductId === item.ecommerceProductId);
      await this.store.add(product, item.quantity, variant);
    }
  }
  async changePickupLocation(locationId) {
    if (!locationId || locationId === this.store.locationId() || this.locationChanging()) return;
    const snapshot = this.cartSnapshot();
    this.locationChanging.set(true);
    try {
      await this.store.select("pickup", locationId);
      await this.restoreCart(snapshot);
    } finally {
      this.locationChanging.set(false);
    }
  }
  async selectDeliveryAddress(address) {
    const snapshot = this.cartSnapshot();
    this.locationChanging.set(true);
    try {
      this.store.setDeliveryAddress(address);
      await this.store.useDelivery(true);
      this.form.patchValue({ deliveryAddress: `${address.area}, ${address.city}`, area: address.area, city: address.city });
      await this.restoreCart(snapshot);
    } finally {
      this.locationChanging.set(false);
    }
  }
  paymentLabel() {
    return this.form.controls.paymentMethod.value === "card" ? this.pickup ? "Pay by card at pickup" : "Card on delivery" : this.pickup ? "Pay cash at pickup" : "Cash on delivery";
  }
  promoCodeChanged() {
    if (this.promoQuote()) this.promoQuote.set(null);
    this.promoError.set("");
  }
  removePromo() {
    this.form.controls.promoCode.setValue("");
    this.promoQuote.set(null);
    this.promoError.set("");
    this.promoStatusRetry.set(false);
    this.error.set("");
  }
  async quotePromo() {
    const code = this.form.controls.promoCode.value.trim();
    const cart = this.store.cart();
    if (!code || !cart) return;
    this.busy.set(true);
    this.promoError.set("");
    try {
      const quote = await this.store.api.quotePromoCode(cart.cartId, this.store.guestToken(), code);
      const productTotal = Number(
        quote.merchandiseSubTotal ?? quote.originalSubTotal ?? quote.subTotal ?? cart.subtotal ?? 0
      );
      const voucherDiscount = Number(quote.promoDiscountAmount ?? 0);
      if (!Number.isFinite(productTotal) || productTotal < 0 || !Number.isFinite(voucherDiscount) || voucherDiscount < 0 || voucherDiscount > productTotal) {
        this.promoQuote.set(null);
        this.promoError.set(
          `This voucher discount (Rs. ${Math.max(0, voucherDiscount).toFixed(0)}) is greater than your product total (Rs. ${Math.max(0, productTotal).toFixed(0)}). Add more products or remove the voucher.`
        );
        return;
      }
      this.promoQuote.set(quote);
      this.promoStatusRetry.set(false);
    } catch (e) {
      this.promoQuote.set(null);
      this.promoError.set(apiMessage(e) ?? "This promo code could not be applied.");
    } finally {
      this.busy.set(false);
    }
  }
  async submit() {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.busy() || this.uncertain() || !this.pickup && this.deliveryCharge() === null)
      return;
    const cart = this.store.cart();
    if (!cart?.items?.length) return;
    this.busy.set(true);
    this.error.set("");
    try {
      const { paymentMethod, changeRequest, promoCode: rawPromoCode, ...details } = this.form.getRawValue();
      const promoCode = rawPromoCode.trim();
      const request = buildCheckoutRequest(
        { ...details, paymentMethod: paymentMethod === "card" ? "Card" : "Cash", notes: [
          paymentMethod === "card" ? this.paymentLabel() : "",
          details.notes,
          changeRequest.trim() ? `Change request: ${changeRequest.trim()}` : ""
        ].filter(Boolean).join("\n") },
        cart.cartId,
        this.pickup ? "pickup" : "delivery",
        this.store.location(),
        this.pickup ? null : this.store.deliveryMapping()
      );
      if (promoCode && !this.promoQuote()) {
        await this.quotePromo();
        if (this.promoQuote()) this.error.set("Review the voucher discount, then place the order again.");
        return;
      }
      const requestWithPromo = promoCode ? {
        ...request,
        promoCode,
        ...this.promoQuote() ? { expectedPromoDiscount: this.promoQuote().promoDiscountAmount } : {}
      } : request;
      let placed;
      if (!promoCode) {
        placed = await this.store.api.checkout(requestWithPromo, this.store.guestToken(), this.store.sessionToken());
      } else {
        placed = await this.placePromoOrder(requestWithPromo, cart.cartId);
      }
      saveRecentOrder(BUSINESS_CONFIG.shortCode, placed.orderNumber);
      this.order.set(placed);
      this.store.completeOrder();
    } catch (e) {
      const promoConflict = !!this.form.controls.promoCode.value.trim() && e instanceof HttpErrorResponse5 && e.status === 409 && e.error && typeof e.error.totalAmount === "number";
      if (promoConflict) {
        this.error.set("The voucher total changed while placing the order. Please apply the voucher again.");
        return;
      }
      if (this.form.controls.promoCode.value.trim() && e instanceof HttpErrorResponse5 && e.status === 503) {
        this.promoStatusRetry.set(true);
        this.error.set("Voucher redemption is still processing. Check the voucher status again.");
        return;
      }
      const rejected = e instanceof HttpErrorResponse5 && e.status >= 400 && e.status < 500;
      if (rejected) {
        this.error.set(apiMessage(e) ?? "The order was not accepted. Check your details and try again.");
      } else {
        this.uncertain.set(true);
        this.error.set(
          "We could not confirm the order. Please contact the restaurant before trying again to avoid a duplicate order."
        );
      }
    } finally {
      this.busy.set(false);
    }
  }
  async placePromoOrder(request, cartId) {
    let requestToSubmit = request;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const response = await this.store.api.checkoutRaw(
          requestToSubmit,
          this.store.guestToken(),
          this.store.sessionToken()
        );
        if (response.status === "PromoPending") {
          this.promoPending.set(true);
          return await this.pollPromoCheckout(cartId);
        }
        return readPlacedOrder(response);
      } catch (e) {
        const conflict = e instanceof HttpErrorResponse5 && e.status === 409 && e.error && typeof e.error.totalAmount === "number";
        if (!conflict || attempt > 0) throw e;
        requestToSubmit = {
          ...request,
          expectedPromoDiscount: Number(e.error.promoDiscountAmount ?? 0),
          expectedTotalAmount: Number(e.error.totalAmount)
        };
      }
    }
    throw new Error("The voucher could not be confirmed.");
  }
  async pollPromoCheckout(cartId) {
    const delays = [2e3, 4e3, 8e3];
    let attempt = 0;
    try {
      while (true) {
        const status = await this.store.api.promoCheckoutStatus(cartId, this.store.guestToken(), this.store.sessionToken());
        if (status.status === "PromoRejected") {
          await this.store.select(this.pickup ? "pickup" : "delivery", this.store.locationId());
          throw new Error("The voucher was rejected. Your cart has been restored without the voucher.");
        }
        if (status.order) return readPlacedOrder(status.order);
        await new Promise((resolve) => setTimeout(resolve, delays[attempt++] ?? 15e3));
      }
    } finally {
      this.promoPending.set(false);
    }
  }
  async retryPromoStatus() {
    const cart = this.store.cart();
    if (!cart) return;
    this.busy.set(true);
    this.promoPending.set(true);
    this.promoStatusRetry.set(false);
    this.error.set("");
    try {
      const placed = await this.pollPromoCheckout(cart.cartId);
      saveRecentOrder(BUSINESS_CONFIG.shortCode, placed.orderNumber);
      this.order.set(placed);
      this.store.completeOrder();
    } catch (e) {
      this.promoStatusRetry.set(e instanceof HttpErrorResponse5 && e.status === 503);
      this.error.set(apiMessage(e) ?? "Voucher redemption is still processing. Try checking its status again.");
    } finally {
      this.busy.set(false);
    }
  }
};
Checkout = __decorateClass([
  Component4({
    selector: "app-checkout",
    imports: [ReactiveFormsModule2, CurrencyPipe2, OrderTracking, ThemeSelect, DeliveryLocation],
    template: `
    @if (order(); as placed) {
      <div class="empty-state" role="status">
        <div class="success-mark">\u2713</div>
        <h3>Thank you for your order!</h3>
        <p>Order {{ placed.orderNumber }}</p>
        <p>Payment: {{ paymentLabel() }}</p>
        @if (pickup) {
          <p>Collect from {{ store.location()?.name }}</p>
          <p>{{ store.location()?.address }}</p>
        }
        <p>Status: {{ placed.orderStatus || placed.status || 'Pending' }}</p>
      </div>
      <app-order-tracking
        [initialOrderNumber]="placed.orderNumber"
        [initialMobile]="form.controls.customerMobile.value"
        [autoStart]="true"
      />
    } @else {
      <form class="checkout-layout" [formGroup]="form" (ngSubmit)="submit()">
        <section class="checkout-details-column">
        <div class="checkout-heading">
          <h3>Checkout</h3>
        </div>
        <div class="checkout-mode-banner">
          <span class="checkout-mode-icon" aria-hidden="true">{{ pickup ? '\u{1F4CD}' : '\u{1F69A}' }}</span>
          <div>
            <p>This is a <strong>{{ pickup ? 'Pickup Order' : 'Delivery Order' }}</strong></p>
            <small>Just a last step, please enter your details.</small>
          </div>
        </div>
        @if (BUSINESS_CONFIG.retail && pickup) {
          <app-theme-select
            label="Pickup branch"
            [value]="store.locationId()"
            [options]="pickupOptions()"
            placeholder="Choose a pickup branch"
            (valueChange)="changePickupLocation($event)"
          />
        } @else if (BUSINESS_CONFIG.retail) {
          <section class="checkout-location-selector">
            <app-delivery-location
              [businessId]="store.business()?.id || ''"
              [locations]="store.locations()"
              [initial]="store.deliveryAddress()"
              [autoSave]="true"
              (selected)="selectDeliveryAddress($event)"
            />
          </section>
        }
        <p class="muted checkout-legacy-intro">{{ pickup ? 'Pickup order' : 'Delivery order' }} \xB7 Guest checkout</p>
        @if (pickup) {
          <section class="pickup-summary">
            <small>PICKUP FROM</small><strong>{{ store.location()?.name }}</strong>
            <p>{{ store.location()?.address }}</p>
          </section>
        }
        <label class="field"
          >Full name<input formControlName="customerName" autocomplete="name"
        /></label>
        <label class="field"
          >Mobile number<input
            formControlName="customerMobile"
            type="tel"
            inputmode="numeric"
            minlength="11"
            maxlength="11"
            pattern="03[0-9]{9}"
            [attr.aria-invalid]="form.controls.customerMobile.touched && form.controls.customerMobile.invalid"
            autocomplete="tel"
            placeholder="03001234567"
        /></label>
        @if (form.controls.customerMobile.touched && form.controls.customerMobile.invalid) {
          <p class="form-error" role="alert">Enter an 11-digit mobile number starting with 03 (e.g. 03001234567).</p>
        }
        <label class="field"
          >Email (optional)<input formControlName="customerEmail" type="email" autocomplete="email"
        /></label>
        @if (!pickup) {
          <label class="field"
            >Delivery address<input formControlName="deliveryAddress" autocomplete="street-address"
          /></label>
          <div class="form-grid">
            <label class="field">Area<input formControlName="area" readonly /></label
            ><label class="field"
              >City<input formControlName="city" autocomplete="address-level2" readonly
            /></label>
          </div>
        }
        <fieldset class="payment-options checkout-payment-options">
          <legend>Payment information</legend>
          <div class="payment-choice-grid">
          <label class="payment-choice"
            ><input
              type="radio"
              formControlName="paymentMethod"
              [value]="pickup ? 'pay-at-pickup' : 'cod'"
            /><span class="payment-method-icon" aria-hidden="true">\u{1F6E1}\uFE0F</span><span
              ><strong>{{ pickup ? 'Pay cash at pickup' : 'Cash on delivery' }}</strong
              ><small>{{
                pickup
                  ? 'Pay at the restaurant when you collect your order.'
                  : 'Pay when your order arrives.'
              }}</small></span
            ></label
          >
          <label class="payment-choice">
            <input type="radio" formControlName="paymentMethod" value="card" />
            <span class="payment-method-icon" aria-hidden="true">\u{1F4B3}</span><span><strong>{{ pickup ? 'Pay by card at pickup' : 'Card on delivery' }}</strong>
              <small>{{ pickup ? 'Pay by card when you collect your order.' : 'Pay by card when your order arrives.' }}</small>
            </span>
          </label>
          </div>
        </fieldset>
        @if (store.paymentTaxError()) {
          <p class="form-error" role="alert">{{ store.paymentTaxError() }}</p>
        }
        <label class="field"
          >Order notes (optional)<textarea
            formControlName="notes"
            rows="2"
            maxlength="500"
          ></textarea>
        </label>
        <label class="field checkout-change-request">Change request<input formControlName="changeRequest" inputmode="numeric" placeholder="Rs.  500" /></label>
        </section>
        <section class="checkout-order-column">
        <section class="promo-code-panel" aria-label="Promo code">
          <label class="field">Promo or gift voucher<input formControlName="promoCode" (input)="promoCodeChanged()" placeholder="Enter promo code" autocomplete="off" /></label>
          <button class="secondary" type="button" (click)="promoQuote() ? removePromo() : quotePromo()" [disabled]="busy() || (!promoQuote() && !form.controls.promoCode.value.trim())">
            {{ promoQuote() ? 'Remove voucher' : 'Apply' }}
          </button>
          @if (promoQuote(); as quote) {
            <p class="promo-success" role="status">Voucher applied: {{ quote.promoDiscountAmount | currency: 'PKR' : 'Rs. ' : '1.0-2' }} off</p>
          }
          @if (promoError()) { <p class="form-error" role="alert">{{ promoError() }}</p> }
        </section>
        <section class="checkout-summary-panel" aria-label="Your order">
          <div class="checkout-summary-heading"><h3>Your order</h3><span>{{ store.cart()?.itemCount || store.cart()?.items?.length || 0 }} item(s)</span></div>
          <div class="checkout-items">
            @for (item of store.cart()?.items || []; track item.id) {
              <div class="checkout-item">
                <img [src]="item.imageUrl || 'assets/product-placeholder.svg'" [alt]="item.productName" />
                <div><strong>{{ item.quantity }} \xD7 {{ item.productName }}</strong><small>{{ item.unitPrice | currency: 'PKR' : 'Rs. ' : '1.0-2' }}</small></div>
                <strong>{{ item.lineTotal | currency: 'PKR' : 'Rs. ' : '1.0-2' }}</strong>
              </div>
            }
          </div>
          <section class="checkout-total-summary" aria-label="Order total">
          @if (discountAmount() > 0) {
            <div class="checkout-total-row">
              <span class="checkout-total-icon" aria-hidden="true">\u25B1</span><span>Discount</span>
              <strong>-{{ discountAmount() | currency: 'PKR' : 'Rs. ' : '1.0-2' }}</strong>
            </div>
          }
          @if (promoQuote()?.promoDiscountAmount; as promoDiscount) {
            <div class="checkout-total-row">
              <span class="checkout-total-icon" aria-hidden="true">\u25B1</span><span>Promo discount</span>
              <strong>-{{ promoDiscount | currency: 'PKR' : 'Rs. ' : '1.0-2' }}</strong>
            </div>
          }
          <div class="checkout-total-row">
            <span class="checkout-total-icon" aria-hidden="true">\u25A4</span>
            <span>Tax ({{ paymentTaxRate() ?? 0 }}%)<small>{{ taxNote() }}</small></span>
            <strong>{{ paymentTaxAmount() | currency: 'PKR' : 'Rs. ' : '1.0-2' }}</strong>
          </div>
          <div class="checkout-total-row">
            <span class="checkout-total-icon" aria-hidden="true">\u25B1</span><span>Delivery Fee</span>
            <strong>{{ pickup ? 'Rs. 0' : (deliveryCharge() === null ? 'Unavailable' : (deliveryCharge() | currency: 'PKR' : 'Rs. ' : '1.0-2')) }}</strong>
          </div>
          <div class="checkout-total-row checkout-total-row--grand">
            <span class="checkout-total-icon" aria-hidden="true">\u25A3</span><span>Total</span>
            <strong>{{ payableTotal() | currency: 'PKR' : 'Rs. ' : '1.0-2' }}</strong>
          </div>
          </section>
        </section>
        @if (error()) {
          <p class="form-error" role="alert">{{ error() }}</p>
        }
        @if (promoPending()) {
          <p class="muted" role="status">Your voucher is being redeemed securely. Checking order status\u2026</p>
        }
        @if (promoStatusRetry()) {
          <button class="secondary" type="button" (click)="retryPromoStatus()" [disabled]="busy()">Check voucher status again</button>
        }
        <button
          class="primary full checkout-submit"
          type="submit"
          [disabled]="
            busy() ||
            locationChanging() ||
            uncertain() ||
            form.invalid ||
            (!pickup && deliveryCharge() === null) ||
            !store.cart()?.items?.length
          "
        >
          {{
            busy() ? (promoPending() ? 'Applying voucher\u2026' : 'Placing order\u2026') : pickup ? 'Place pickup order \u2197' : 'Place delivery order \u2197'
          }}
        </button>
        @if (pickup) {
          <p class="muted checkout-payment-note">
            You\u2019ll pay at pickup. Your order remains unpaid until the restaurant collects payment.
          </p>
        }
        @if (form.touched && form.invalid) {
          <p class="form-error">
            {{
              pickup
                ? 'Enter your name and a valid mobile number. Check your email if provided.'
                : 'Enter your name, valid mobile number, delivery address, area and city.'
            }}
          </p>
        }
        </section>
      </form>
    }
  `
  })
], Checkout);

// tests/client-test-exports.ts
import { FormBuilder as FormBuilder3 } from "@angular/forms";
import { CurrencyPipe as CurrencyPipe3 } from "@angular/common";
import { HttpErrorResponse as HttpErrorResponse6 } from "@angular/common/http";
export {
  BrandTheme,
  Checkout,
  CurrencyPipe3 as CurrencyPipe,
  FormBuilder3 as FormBuilder,
  FormControl,
  HttpErrorResponse6 as HttpErrorResponse,
  OrderTracking,
  StorefrontApi,
  StorefrontStore,
  Validators3 as Validators,
  trackingError
};
