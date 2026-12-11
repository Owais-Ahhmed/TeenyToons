import { Component, inject, signal, OnDestroy } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { CurrencyPipe } from '@angular/common';
import { StorefrontStore } from '../../core/state/storefront-store';
import { Order } from '../../core/models/storefront.models';
@Component({
  selector: 'app-account',
  imports: [ReactiveFormsModule, CurrencyPipe],
  template: ` @if (!store.locationId()) {
      <p class="notice">Select a fulfillment location before signing in.</p>
    } @else if (!store.sessionToken()) {
      <p class="muted">Sign in with your mobile number to view private order history.</p>
      <form [formGroup]="form" (ngSubmit)="sent() ? verify() : request()">
        <label class="field"
          >Mobile number<input
            type="tel"
            inputmode="numeric"
            minlength="11"
            maxlength="11"
            pattern="03[0-9]{9}"
            [attr.aria-invalid]="form.controls.mobileNumber.touched && form.controls.mobileNumber.invalid"
            autocomplete="tel"
            formControlName="mobileNumber"
            [readOnly]="sent()"
            placeholder="03001234567"
        /></label>
        @if (form.controls.mobileNumber.touched && form.controls.mobileNumber.invalid) {
          <p class="form-error" role="alert">Enter an 11-digit mobile number starting with 03 (e.g. 03001234567).</p>
        }
        @if (sent()) {
          <label class="field"
            >Six-digit code<input
              formControlName="otp"
              inputmode="numeric"
              autocomplete="one-time-code"
              maxlength="6" /></label
          ><label class="field"
            >Full name<input formControlName="fullName" autocomplete="name" /></label
          ><label class="field"
            >Email (optional)<input formControlName="email" type="email"
          /></label>
        }
        <button class="primary full" [disabled]="busy()" type="submit">
          {{ busy() ? 'Please wait…' : sent() ? 'Verify & view orders' : 'Send verification code' }}
        </button>
        @if (sent()) {
          <div class="otp-actions">
            <button
              class="text-button"
              type="button"
              [disabled]="cooldown() > 0 || busy()"
              (click)="request()"
            >
              {{ cooldown() > 0 ? 'Resend in ' + cooldown() + 's' : 'Resend code' }}</button
            ><button class="text-button" type="button" (click)="sent.set(false)">
              Change number
            </button>
          </div>
        }
      </form>
    } @else {
      <div class="total-row">
        <strong>Order history</strong
        ><button class="text-button" (click)="store.logout(); orders.set([])">Sign out</button>
      </div>
      @if (store.loyalty(); as loyalty) {
        <section class="loyalty-summary" aria-label="Loyalty summary">
          <div class="loyalty-summary-heading">
            <strong>{{ loyalty.loyaltyProgramName || 'Loyalty rewards' }}</strong>
            @if (loyalty.membershipTierName) { <span>{{ loyalty.membershipTierName }}</span> }
          </div>
          <div class="loyalty-summary-grid">
            <div><small>Points</small><strong>{{ loyalty.pointsBalance }}</strong></div>
            <div><small>Cash value</small><strong>{{ loyalty.availableCashValue | currency: 'PKR' : 'Rs. ' : '1.0-2' }}</strong></div>
          </div>
          @if (loyalty.canRedeem) {
            <p class="muted">Redeem from {{ loyalty.minimumRedeemPoints }} points · {{ loyalty.membershipTierCode || 'Eligible member' }}</p>
          } @else {
            <p class="muted">Minimum to redeem: {{ loyalty.minimumRedeemPoints }} points</p>
          }
        </section>
      } @else if (store.loyaltyError()) {
        <p class="notice">{{ store.loyaltyError() }}</p>
      }
      <button class="text-button" (click)="load()" [disabled]="busy()">
        {{ busy() ? 'Loading…' : 'Refresh orders' }}
      </button>
      @for (order of orders(); track order.orderNumber) {
        <div class="cart-line">
          <div>
            <strong>{{ order.orderNumber }}</strong>
            <p>{{ order.orderStatus || order.status }}</p>
          </div>
          <strong>{{ order.grandTotal | currency: 'PKR' : 'Rs. ' : '1.0-2' }}</strong>
        </div>
      }
      @if (loaded() && !orders().length) {
        <p class="muted">No orders yet.</p>
      }
    }
    @if (error()) {
      <p role="alert" class="form-error">{{ error() }}</p>
    }`,
})
export class Account implements OnDestroy {
  readonly store = inject(StorefrontStore);
  private fb = inject(FormBuilder);
  readonly busy = signal(false);
  readonly sent = signal(false);
  readonly error = signal('');
  readonly cooldown = signal(0);
  readonly orders = signal<Order[]>([]);
  readonly loaded = signal(false);
  private timer?: ReturnType<typeof setInterval>;
  readonly form = this.fb.nonNullable.group({
    mobileNumber: ['', [Validators.required, Validators.pattern(/^03[0-9]{9}$/)]],
    otp: [''],
    fullName: [''],
    email: ['', Validators.email],
  });
  constructor() {
    if (this.store.sessionToken()) void this.load();
  }
  async request() {
    this.form.controls.mobileNumber.markAsTouched();
    if (this.form.controls.mobileNumber.invalid || this.cooldown() > 0 || this.busy()) {
      this.error.set('Enter an 11-digit mobile number starting with 03 (e.g. 03001234567).');
      return;
    }
    this.busy.set(true);
    this.error.set('');
    try {
      await this.store.api.requestOtp(this.form.getRawValue().mobileNumber);
      this.sent.set(true);
      this.cooldown.set(60);
      clearInterval(this.timer);
      this.timer = setInterval(() => {
        this.cooldown.update((n) => Math.max(0, n - 1));
        if (!this.cooldown()) clearInterval(this.timer);
      }, 1000);
    } catch {
      this.error.set('Unable to send the code. Please try again shortly.');
    } finally {
      this.busy.set(false);
    }
  }
  async verify() {
    const v = this.form.getRawValue();
    if (this.busy() || !/^\d{6}$/.test(v.otp) || !v.fullName.trim() || this.form.invalid) {
      this.error.set('Enter your name, a valid email if supplied, and the six-digit code.');
      return;
    }
    this.busy.set(true);
    this.error.set('');
    try {
      const result = await this.store.api.verifyOtp({
        ...v,
        email: v.email.trim() || null,
        businessId: this.store.business()!.id,
        businessLocationId: this.store.locationId(),
      });
      if (!result.customerSessionToken) throw new Error();
      this.store.saveSession(result.customerSessionToken);
      await this.store.restoreCustomer();
      await this.load();
    } catch {
      this.error.set('The code could not be verified. Check it or request a new code.');
    } finally {
      this.busy.set(false);
    }
  }
  async load() {
    this.busy.set(true);
    this.error.set('');
    try {
      const result = await this.store.api.orders(
        this.store.business()!.id,
        this.store.locationId(),
        this.store.sessionToken(),
      );
      if (!Array.isArray(result)) throw new Error();
      this.orders.set(result);
      this.loaded.set(true);
    } catch {
      this.error.set(
        'Unable to load orders. Your session may have expired; sign out and verify your mobile again.',
      );
    } finally {
      this.busy.set(false);
    }
  }
  ngOnDestroy() {
    clearInterval(this.timer);
  }
}
