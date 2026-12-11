import { saveRecentOrder } from '../tracking/recent-orders';
import { BUSINESS_CONFIG } from '../../config/business.config';
import { apiMessage } from '../../core/api/api-message';
import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { CurrencyPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { StorefrontStore } from '../../core/state/storefront-store';
import { CheckoutRequest, Order, PromoCheckoutStatus, PromoQuote } from '../../core/models/storefront.models';
import { buildCheckoutRequest, readPlacedOrder } from './checkout-request';
import { OrderTracking } from '../tracking/order-tracking';
import { ThemeSelect } from '../../shared/components/theme-select';
import { DeliveryLocation } from '../fulfillment/delivery-location';
import { DeliveryAddress } from '../../config/delivery-areas.config';
@Component({
  selector: 'app-checkout',
  imports: [ReactiveFormsModule, CurrencyPipe, OrderTracking, ThemeSelect, DeliveryLocation],
  template: `
    @if (order(); as placed) {
      <div class="empty-state" role="status">
        <div class="success-mark">✓</div>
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
          <span class="checkout-mode-icon" aria-hidden="true">{{ pickup ? '📍' : '🚚' }}</span>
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
        <p class="muted checkout-legacy-intro">{{ pickup ? 'Pickup order' : 'Delivery order' }} · Guest checkout</p>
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
            /><span class="payment-method-icon" aria-hidden="true">🛡️</span><span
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
            <span class="payment-method-icon" aria-hidden="true">💳</span><span><strong>{{ pickup ? 'Pay by card at pickup' : 'Card on delivery' }}</strong>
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
                <div><strong>{{ item.quantity }} × {{ item.productName }}</strong><small>{{ item.unitPrice | currency: 'PKR' : 'Rs. ' : '1.0-2' }}</small></div>
                <strong>{{ item.lineTotal | currency: 'PKR' : 'Rs. ' : '1.0-2' }}</strong>
              </div>
            }
          </div>
          <section class="checkout-total-summary" aria-label="Order total">
          @if (discountAmount() > 0) {
            <div class="checkout-total-row">
              <span class="checkout-total-icon" aria-hidden="true">▱</span><span>Discount</span>
              <strong>-{{ discountAmount() | currency: 'PKR' : 'Rs. ' : '1.0-2' }}</strong>
            </div>
          }
          @if (promoQuote()?.promoDiscountAmount; as promoDiscount) {
            <div class="checkout-total-row">
              <span class="checkout-total-icon" aria-hidden="true">▱</span><span>Promo discount</span>
              <strong>-{{ promoDiscount | currency: 'PKR' : 'Rs. ' : '1.0-2' }}</strong>
            </div>
          }
          <div class="checkout-total-row">
            <span class="checkout-total-icon" aria-hidden="true">▤</span>
            <span>Tax ({{ paymentTaxRate() ?? 0 }}%)<small>{{ taxNote() }}</small></span>
            <strong>{{ paymentTaxAmount() | currency: 'PKR' : 'Rs. ' : '1.0-2' }}</strong>
          </div>
          <div class="checkout-total-row">
            <span class="checkout-total-icon" aria-hidden="true">▱</span><span>Delivery Fee</span>
            <strong>{{ pickup ? 'Rs. 0' : (deliveryCharge() === null ? 'Unavailable' : (deliveryCharge() | currency: 'PKR' : 'Rs. ' : '1.0-2')) }}</strong>
          </div>
          <div class="checkout-total-row checkout-total-row--grand">
            <span class="checkout-total-icon" aria-hidden="true">▣</span><span>Total</span>
            <strong>{{ payableTotal() | currency: 'PKR' : 'Rs. ' : '1.0-2' }}</strong>
          </div>
          </section>
        </section>
        @if (error()) {
          <p class="form-error" role="alert">{{ error() }}</p>
        }
        @if (promoPending()) {
          <p class="muted" role="status">Your voucher is being redeemed securely. Checking order status…</p>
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
            busy() ? (promoPending() ? 'Applying voucher…' : 'Placing order…') : pickup ? 'Place pickup order ↗' : 'Place delivery order ↗'
          }}
        </button>
        @if (pickup) {
          <p class="muted checkout-payment-note">
            You’ll pay at pickup. Your order remains unpaid until the restaurant collects payment.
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
  `,
})
export class Checkout {
  readonly store = inject(StorefrontStore);
  readonly BUSINESS_CONFIG = BUSINESS_CONFIG;
  private fb = inject(FormBuilder);
  readonly pickup = this.store.mode() === 'pickup';
  readonly pickupOptions = computed(() => this.store.locations().map(location => ({
    value: location.id,
    label: `${location.name} — ${location.address}`,
  })));
  readonly locationChanging = signal(false);
  readonly deliveryCharge = computed(() =>
    this.pickup ? 0 : (this.store.deliveryMapping()?.deliveryCharges ?? null),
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
    return this.store.paymentTaxRate(method === 'card' ? 'Card' : 'Cash');
  }
  paymentTaxAmount() {
    const rate = this.paymentTaxRate();
    // Tax is calculated from original product prices, before item or voucher discounts.
    const taxableSubtotal = this.promoQuote()?.originalSubTotal ?? this.originalSubtotal();
    return rate === null ? 0 : taxableSubtotal * rate / 100;
  }
  taxNote() {
    return this.form.controls.paymentMethod.value === 'card'
      ? '*Pay online & enjoy the card tax rate.'
      : '*Cash payment tax applies.';
  }
  payableTotal() {
    const base = this.promoQuote()?.subTotal ?? this.store.cart()?.subtotal ?? null;
    const fee = this.deliveryCharge();
    return base === null || fee === null ? null : base + fee + this.paymentTaxAmount();
  }
  readonly busy = signal(false);
  readonly uncertain = signal(false);
  readonly error = signal('');
  readonly promoError = signal('');
  readonly promoQuote = signal<PromoQuote | null>(null);
  readonly promoPending = signal(false);
  readonly promoStatusRetry = signal(false);
  readonly order = signal<Order | null>(null);
  readonly form = this.fb.nonNullable.group({
    customerName: ['', [Validators.required, Validators.pattern(/\S/)]],
    customerMobile: ['', [Validators.required, Validators.pattern(/^03[0-9]{9}$/)]],
    customerEmail: ['', Validators.email],
    deliveryAddress: ['', this.pickup ? [] : [Validators.required, Validators.pattern(/\S/)]],
    area: [this.store.deliveryAddress()?.area || '', this.pickup ? [] : [Validators.required]],
    city: [this.store.deliveryAddress()?.city || '', this.pickup ? [] : [Validators.required]],
    notes: [''],
    changeRequest: [''],
    promoCode: [''],
    paymentMethod: [this.pickup ? 'pay-at-pickup' : 'cod', [Validators.required, Validators.pattern(this.pickup ? /^(pay-at-pickup|card)$/ : /^(cod|card)$/)]],
  });
  private cartSnapshot() {
    return (this.store.cart()?.items ?? []).map(item => ({
      item,
      product: this.store.products().find(product =>
        product.id === item.ecommerceProductId || product.variants?.some(variant => variant.ecommerceProductId === item.ecommerceProductId),
      ),
    }));
  }
  private async restoreCart(snapshot: ReturnType<Checkout['cartSnapshot']>) {
    for (const { item, product } of snapshot) {
      if (!product) continue;
      const variant = product.variants?.find(option => option.ecommerceProductId === item.ecommerceProductId);
      await this.store.add(product, item.quantity, variant);
    }
  }
  async changePickupLocation(locationId: string) {
    if (!locationId || locationId === this.store.locationId() || this.locationChanging()) return;
    const snapshot = this.cartSnapshot();
    this.locationChanging.set(true);
    try {
      await this.store.select('pickup', locationId);
      await this.restoreCart(snapshot);
    } finally { this.locationChanging.set(false); }
  }
  async selectDeliveryAddress(address: DeliveryAddress) {
    const snapshot = this.cartSnapshot();
    this.locationChanging.set(true);
    try {
      this.store.setDeliveryAddress(address);
      await this.store.useDelivery(true);
      this.form.patchValue({ deliveryAddress: `${address.area}, ${address.city}`, area: address.area, city: address.city });
      await this.restoreCart(snapshot);
    } finally { this.locationChanging.set(false); }
  }
  paymentLabel() {
    return this.form.controls.paymentMethod.value === 'card'
      ? (this.pickup ? 'Pay by card at pickup' : 'Card on delivery')
      : (this.pickup ? 'Pay cash at pickup' : 'Cash on delivery');
  }
  promoCodeChanged() {
    // An edited code must be applied again; never reuse the previous quote.
    if (this.promoQuote()) this.promoQuote.set(null);
    this.promoError.set('');
  }
  removePromo() {
    this.form.controls.promoCode.setValue('');
    this.promoQuote.set(null);
    this.promoError.set('');
    this.promoStatusRetry.set(false);
    this.error.set('');
  }
  async quotePromo() {
    const code = this.form.controls.promoCode.value.trim();
    const cart = this.store.cart();
    if (!code || !cart) return;
    this.busy.set(true); this.promoError.set('');
    try {
      const quote = await this.store.api.quotePromoCode(cart.cartId, this.store.guestToken(), code);
      const productTotal = Number(
        quote.merchandiseSubTotal ?? quote.originalSubTotal ?? quote.subTotal ?? cart.subtotal ?? 0,
      );
      const voucherDiscount = Number(quote.promoDiscountAmount ?? 0);
      if (
        !Number.isFinite(productTotal) ||
        productTotal < 0 ||
        !Number.isFinite(voucherDiscount) ||
        voucherDiscount < 0 ||
        voucherDiscount > productTotal
      ) {
        this.promoQuote.set(null);
        this.promoError.set(
          `This voucher discount (Rs. ${Math.max(0, voucherDiscount).toFixed(0)}) is greater than your product total (Rs. ${Math.max(0, productTotal).toFixed(0)}). Add more products or remove the voucher.`,
        );
        return;
      }
      this.promoQuote.set(quote);
      this.promoStatusRetry.set(false);
    } catch (e) {
      this.promoQuote.set(null);
      this.promoError.set(apiMessage(e) ?? 'This promo code could not be applied.');
    } finally { this.busy.set(false); }
  }
  async submit() {
    this.form.markAllAsTouched();
    if (
      this.form.invalid ||
      this.busy() ||
      this.uncertain() ||
      (!this.pickup && this.deliveryCharge() === null)
    )
      return;
    const cart = this.store.cart();
    if (!cart?.items?.length) return;
    this.busy.set(true);
    this.error.set('');
    try {
      const { paymentMethod, changeRequest, promoCode: rawPromoCode, ...details } = this.form.getRawValue();
      const promoCode = rawPromoCode.trim();
      const request = buildCheckoutRequest(
      { ...details, paymentMethod: paymentMethod === 'card' ? 'Card' : 'Cash', notes: [
          paymentMethod === 'card' ? this.paymentLabel() : '',
          details.notes,
          changeRequest.trim() ? `Change request: ${changeRequest.trim()}` : '',
        ].filter(Boolean).join('\n') },
        cart.cartId,
        this.pickup ? 'pickup' : 'delivery',
        this.store.location(),
        this.pickup ? null : this.store.deliveryMapping(),
      );
      if (promoCode && !this.promoQuote()) {
        await this.quotePromo();
        if (this.promoQuote()) this.error.set('Review the voucher discount, then place the order again.');
        return;
      }
      const requestWithPromo = promoCode ? {
        ...request,
        promoCode,
        ...(this.promoQuote() ? { expectedPromoDiscount: this.promoQuote()!.promoDiscountAmount } : {}),
      } : request;
      let placed: Order;
      if (!promoCode) {
        placed = await this.store.api.checkout(requestWithPromo, this.store.guestToken(), this.store.sessionToken());
      } else {
        // If the server recalculates the voucher total, accept that result and
        // retry internally. The customer should not need a second click.
        placed = await this.placePromoOrder(requestWithPromo, cart.cartId);
      }
      saveRecentOrder(BUSINESS_CONFIG.shortCode, placed.orderNumber);
      this.order.set(placed);
      this.store.completeOrder();
    } catch (e) {
      const promoConflict = !!this.form.controls.promoCode.value.trim() && e instanceof HttpErrorResponse && e.status === 409 && e.error && typeof e.error.totalAmount === 'number';
      if (promoConflict) {
        this.error.set('The voucher total changed while placing the order. Please apply the voucher again.');
        return;
      }
      if (this.form.controls.promoCode.value.trim() && e instanceof HttpErrorResponse && e.status === 503) {
        this.promoStatusRetry.set(true);
        this.error.set('Voucher redemption is still processing. Check the voucher status again.');
        return;
      }
      const rejected = e instanceof HttpErrorResponse && e.status >= 400 && e.status < 500;
      if (rejected) {
        this.error.set(apiMessage(e) ?? 'The order was not accepted. Check your details and try again.');
      } else {
        this.uncertain.set(true);
        this.error.set(
          'We could not confirm the order. Please contact the restaurant before trying again to avoid a duplicate order.',
        );
      }
    } finally {
      this.busy.set(false);
    }
  }
  private async placePromoOrder(request: CheckoutRequest, cartId: string): Promise<Order> {
    let requestToSubmit = request;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const response = await this.store.api.checkoutRaw(
          requestToSubmit,
          this.store.guestToken(),
          this.store.sessionToken(),
        );
        if ((response as PromoCheckoutStatus).status === 'PromoPending') {
          this.promoPending.set(true);
          return await this.pollPromoCheckout(cartId);
        }
        return readPlacedOrder(response);
      } catch (e) {
        const conflict = e instanceof HttpErrorResponse && e.status === 409 && e.error && typeof e.error.totalAmount === 'number';
        if (!conflict || attempt > 0) throw e;
        requestToSubmit = {
          ...request,
          expectedPromoDiscount: Number(e.error.promoDiscountAmount ?? 0),
          expectedTotalAmount: Number(e.error.totalAmount),
        };
      }
    }
    throw new Error('The voucher could not be confirmed.');
  }
  private async pollPromoCheckout(cartId: string): Promise<Order> {
    const delays = [2000, 4000, 8000];
    let attempt = 0;
    try {
      while (true) {
        const status = await this.store.api.promoCheckoutStatus(cartId, this.store.guestToken(), this.store.sessionToken());
        if (status.status === 'PromoRejected') {
          await this.store.select(this.pickup ? 'pickup' : 'delivery', this.store.locationId());
          throw new Error('The voucher was rejected. Your cart has been restored without the voucher.');
        }
        if (status.order) return readPlacedOrder(status.order);
        await new Promise(resolve => setTimeout(resolve, delays[attempt++] ?? 15000));
      }
    } finally {
      this.promoPending.set(false);
    }
  }
  async retryPromoStatus() {
    const cart = this.store.cart();
    if (!cart) return;
    this.busy.set(true); this.promoPending.set(true); this.promoStatusRetry.set(false); this.error.set('');
    try {
      const placed = await this.pollPromoCheckout(cart.cartId);
      saveRecentOrder(BUSINESS_CONFIG.shortCode, placed.orderNumber);
      this.order.set(placed);
      this.store.completeOrder();
    } catch (e) {
      this.promoStatusRetry.set(e instanceof HttpErrorResponse && e.status === 503);
      this.error.set(apiMessage(e) ?? 'Voucher redemption is still processing. Try checking its status again.');
    } finally { this.busy.set(false); }
  }
}
