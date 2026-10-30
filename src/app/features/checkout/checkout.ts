import { saveRecentOrder } from '../tracking/recent-orders';
import { BUSINESS_CONFIG } from '../../config/business.config';
import { apiMessage } from '../../core/api/api-message';
import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { CurrencyPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { StorefrontStore } from '../../core/state/storefront-store';
import { Order } from '../../core/models/storefront.models';
import { buildCheckoutRequest } from './checkout-request';
import { OrderTracking } from '../tracking/order-tracking';
@Component({
  selector: 'app-checkout',
  imports: [ReactiveFormsModule, CurrencyPipe, OrderTracking],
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
      <form [formGroup]="form" (ngSubmit)="submit()">
        <p class="muted">{{ pickup ? 'Pickup order' : 'Delivery order' }} · Guest checkout</p>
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
        <fieldset class="payment-options">
          <legend>Payment method</legend>
          <label class="payment-choice"
            ><input
              type="radio"
              formControlName="paymentMethod"
              [value]="pickup ? 'pay-at-pickup' : 'cod'"
            /><span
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
            <span><strong>{{ pickup ? 'Pay by card at pickup' : 'Card on delivery' }}</strong>
              <small>{{ pickup ? 'Pay by card when you collect your order.' : 'Pay by card when your order arrives.' }}</small>
            </span>
          </label>
        </fieldset>
        <label class="field"
          >Order notes (optional)<textarea
            formControlName="notes"
            rows="2"
            maxlength="500"
          ></textarea>
        </label>
        <div class="total-row">
          <span>Subtotal</span
          ><strong>{{ store.cart()?.subtotal | currency: 'PKR' : 'Rs. ' : '1.0-2' }}</strong>
        </div>
        @if (pickup) {
          <div class="total-row"><span>Delivery charges</span><strong>Rs. 0</strong></div>
          <p class="muted">
            You’ll pay at pickup. Your order remains unpaid until the restaurant collects payment.
          </p>
        } @else {
          <div class="total-row">
            <span>Delivery charges</span>
            <strong>{{ deliveryCharge() === null ? 'Unavailable' : (deliveryCharge() | currency: 'PKR' : 'Rs. ' : '1.0-2') }}</strong>
          </div>
        }
        @if (store.orderTotal() !== null) {
          <div class="total-row"><strong>Total amount</strong><strong>{{ store.orderTotal() | currency: 'PKR' : 'Rs. ' : '1.0-2' }}</strong></div>
        }
        @if (error()) {
          <p class="form-error" role="alert">{{ error() }}</p>
        }
        <button
          class="primary full"
          type="submit"
          [disabled]="
            busy() ||
            uncertain() ||
            (!pickup && deliveryCharge() === null) ||
            !store.cart()?.items?.length
          "
        >
          {{
            busy() ? 'Placing order…' : pickup ? 'Place pickup order ↗' : 'Place delivery order ↗'
          }}
        </button>
        @if (form.touched && form.invalid) {
          <p class="form-error">
            {{
              pickup
                ? 'Enter your name and a valid mobile number. Check your email if provided.'
                : 'Enter your name, valid mobile number, delivery address, area and city.'
            }}
          </p>
        }
      </form>
    }
  `,
})
export class Checkout {
  readonly store = inject(StorefrontStore);
  private fb = inject(FormBuilder);
  readonly pickup = this.store.mode() === 'pickup';
  readonly deliveryCharge = computed(() =>
    this.pickup ? 0 : (this.store.deliveryMapping()?.deliveryCharges ?? null),
  );
  readonly busy = signal(false);
  readonly uncertain = signal(false);
  readonly error = signal('');
  readonly order = signal<Order | null>(null);
  readonly form = this.fb.nonNullable.group({
    customerName: ['', [Validators.required, Validators.pattern(/\S/)]],
    customerMobile: ['', [Validators.required, Validators.pattern(/^03[0-9]{9}$/)]],
    customerEmail: ['', Validators.email],
    deliveryAddress: ['', this.pickup ? [] : [Validators.required, Validators.pattern(/\S/)]],
    area: [this.store.deliveryAddress()?.area || '', this.pickup ? [] : [Validators.required]],
    city: [this.store.deliveryAddress()?.city || '', this.pickup ? [] : [Validators.required]],
    notes: [''],
    paymentMethod: [this.pickup ? 'pay-at-pickup' : 'cod', [Validators.required, Validators.pattern(this.pickup ? /^(pay-at-pickup|card)$/ : /^(cod|card)$/)]],
  });
  paymentLabel() {
    return this.form.controls.paymentMethod.value === 'card'
      ? (this.pickup ? 'Pay by card at pickup' : 'Card on delivery')
      : (this.pickup ? 'Pay cash at pickup' : 'Cash on delivery');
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
      const { paymentMethod, ...details } = this.form.getRawValue();
      const request = buildCheckoutRequest(
        { ...details, notes: paymentMethod === 'card'
          ? [this.paymentLabel(), details.notes].filter(Boolean).join('\n')
          : details.notes },
        cart.cartId,
        this.pickup ? 'pickup' : 'delivery',
        this.store.location(),
        this.pickup ? null : this.store.deliveryMapping(),
      );
      const placed = await this.store.api.checkout(
        request,
        this.store.guestToken(),
        this.store.sessionToken(),
      );
      saveRecentOrder(BUSINESS_CONFIG.shortCode, placed.orderNumber);
      this.order.set(placed);
      this.store.completeOrder();
    } catch (e) {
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
}
