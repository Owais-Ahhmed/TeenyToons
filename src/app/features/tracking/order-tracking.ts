import { HubConnection, HubConnectionBuilder, HttpTransportType, LogLevel } from '@microsoft/signalr';
import { environment } from '../../../environments/environment';
import { readTracking } from '../../core/models/tracking-contract';
import { trackingError } from '../../core/api/tracking-error';
import {
  afterNextRender,
  Component,
  computed,
  inject,
  input,
  OnDestroy,
  signal,
} from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { StorefrontApi } from '../../core/api/storefront-api';
import { OrderTracking as TrackingStatus } from '../../core/models/storefront.models';

@Component({
  selector: 'app-order-tracking',
  imports: [ReactiveFormsModule, CurrencyPipe, DatePipe],
  template: `
    <p class="muted">Use your order number and the mobile number entered at checkout.</p>
    <form [formGroup]="form" (ngSubmit)="track()">
      <label class="field"
        >Order number<input
          formControlName="orderNumber"
          autocomplete="off"
          placeholder="WEB-…" /></label
      ><label class="field"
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
        {{ busy() ? 'Checking order…' : status() ? 'Refresh tracking' : 'Track order ↗' }}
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
            autoUpdating() ? '● Live updates' : 'Current status'
          }}</span>
        </div>
        <h3>{{ statusLabel(order.orderStatus) }}</h3>
        @if (order.orderStatus === 'Cancelled' || order.orderStatus === 'Rejected') {
          <p class="notice">Please contact the restaurant for assistance with this order.</p>
        } @else {
          <ol class="tracking-steps">
            @for (step of steps(); track step; let i = $index) {
              <li [class.complete]="i <= stepIndex()">{{ statusLabel(step) }}</li>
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
  `,
})
export class OrderTracking implements OnDestroy {
  readonly initialOrderNumber = input('');
  readonly initialMobile = input('');
  readonly autoStart = input(false);
  private api = inject(StorefrontApi);
  private fb = inject(FormBuilder);
  private connection?: HubConnection;
  private trackedOrderId?: string;
  private sequence = 0;
  private disposed = false;
  readonly busy = signal(false);
  readonly error = signal('');
  readonly status = signal<TrackingStatus | null>(null);
  readonly autoUpdating = signal(false);
  readonly connectionNotice = signal('');
  readonly form = this.fb.nonNullable.group({
    orderNumber: ['', Validators.required],
    mobileNumber: ['', [Validators.required, Validators.pattern(/^03[0-9]{9}$/)]],
  });
  readonly steps = computed(() => [
    'Pending',
    'Confirmed',
    'Processing',
    this.status()?.orderStatus === 'Ready' ? 'Ready' : 'OutForDelivery',
    'Delivered',
  ]);
  readonly stepIndex = computed(() => this.steps().indexOf(this.status()?.orderStatus || ''));
  constructor() {
    afterNextRender(() => {
      this.form.patchValue({
        orderNumber: this.initialOrderNumber(),
        mobileNumber: this.initialMobile(),
      });
      if (this.autoStart() && this.form.valid) void this.track();
    });
  }
  statusLabel(status: string) {
    return status.replace(/([a-z])([A-Z])/g, '$1 $2');
  }
  async track() {
    this.form.markAllAsTouched();
    if (this.disposed || this.form.invalid || this.busy()) return;
    const sequence = ++this.sequence;
    this.busy.set(true);
    const previous = this.connection;
    this.connection = undefined;
    this.autoUpdating.set(false);
    const previousOrderId = this.trackedOrderId;
    this.trackedOrderId = undefined;
    if (previous) await this.stopConnection(previous, previousOrderId);
    if (this.disposed || sequence !== this.sequence) return;
    this.error.set('');
    this.connectionNotice.set('');
    const { orderNumber, mobileNumber } = this.form.getRawValue();
    const credentials = { orderNumber: orderNumber.trim(), mobileNumber: mobileNumber.trim() };
    this.status.set(null);
    try {
      const status = await this.api.tracking(credentials.orderNumber, credentials.mobileNumber);
      if (this.disposed || sequence !== this.sequence) return;
      this.status.set(status);
      await this.connect(sequence, status.orderNumber, credentials.mobileNumber);
    } catch (error) {
      if (!this.disposed && sequence === this.sequence) this.error.set(trackingError(error));
    } finally {
      if (!this.disposed && sequence === this.sequence) this.busy.set(false);
    }
  }
  private async connect(sequence: number, orderNumber: string, mobileNumber: string) {
    const connection = new HubConnectionBuilder()
      .withUrl(`${environment.apiBaseUrl}/ecommerceService/ecommerce-order-hub`, {
        transport: HttpTransportType.LongPolling,
        withCredentials: false,
      })
      .configureLogging(LogLevel.None)
      .withAutomaticReconnect([0, 2000, 10000, 30000])
      .build();
    this.connection = connection;
    this.trackedOrderId = this.status()?.orderId;
    const current = () => !this.disposed && sequence === this.sequence && this.connection === connection;
    const join = () => connection.invoke('TrackOrder', orderNumber, mobileNumber);
    connection.on('OrderTrackingUpdated', (payload: unknown) => {
      if (!current()) return;
      try {
        const update = readTracking(payload);
        if (update.orderNumber.toUpperCase() !== orderNumber.toUpperCase()) return;
        this.status.set(update);
        this.trackedOrderId = update.orderId ?? this.trackedOrderId;
      } catch { /* Preserve the verified status on malformed updates. */ }
    });
    connection.onreconnecting(() => {
      if (!current()) return;
      this.autoUpdating.set(false);
      this.connectionNotice.set('Reconnecting to live updates…');
    });
    connection.onreconnected(async () => {
      if (!current()) return;
      try {
        await join();
        if (current()) { this.autoUpdating.set(true); this.connectionNotice.set(''); }
      } catch {
        if (current()) this.connectionNotice.set('Could not reconnect. Use Refresh tracking.');
      }
    });
    connection.onclose(() => {
      if (!current()) return;
      this.autoUpdating.set(false);
      this.connectionNotice.set('Live updates stopped. Use Refresh tracking.');
    });
    try {
      await connection.start();
      if (!current()) { await connection.stop(); return; }
      await join();
      if (current()) { this.autoUpdating.set(true); this.connectionNotice.set(''); }
    } catch {
      await connection.stop().catch(() => {});
      if (current()) {
        this.autoUpdating.set(false);
        this.connectionNotice.set('Live updates are unavailable. Use Refresh tracking.');
      }
    }
  }
  private async stopConnection(connection: HubConnection, orderId?: string) {
    try {
      if (orderId && connection.state === 'Connected') await connection.invoke('StopTrackingOrder', orderId);
    } catch { /* Stopping the connection also releases the subscription. */ }
    finally { await connection.stop().catch(() => {}); }
  }
  ngOnDestroy() {
    this.disposed = true;
    this.sequence++;
    this.autoUpdating.set(false);
    const connection = this.connection;
    this.connection = undefined;
    if (connection) void this.stopConnection(connection, this.trackedOrderId);
  }
}
