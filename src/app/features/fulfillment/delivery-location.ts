import { afterNextRender, Component, DestroyRef, computed, effect, inject, input, output, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { PLATFORM_ID } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { DeliveryAddress } from '../../config/delivery-areas.config';
import { BusinessLocation, DeliveryArea } from '../../core/models/storefront.models';
import { StorefrontApi } from '../../core/api/storefront-api';
import { ThemeSelect } from '../../shared/components/theme-select';

@Component({
  selector: 'app-delivery-location',
  imports: [ThemeSelect],
  template: `
    <p class="muted fulfillment-prompt">Please select your location</p>
    <div class="current-location-wrap">
      <button class="current-location-button" type="button" (click)="locate()" [disabled]="locating() || busy()">
        <span class="current-location-icon" aria-hidden="true">⌖</span>
        {{ locating() ? 'Finding your location…' : 'Use Current Location' }}
      </button>
    </div>
    @if (error()) { <p role="alert" class="form-error">{{ error() }}</p> }
    @if (areasLoading()) { <p role="status" class="muted">Loading delivery areas…</p> }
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
    @if (!autoSave()) { <button class="primary full" type="button" (click)="save()" [disabled]="!chosen() || busy() || locating() || areasLoading()">Save delivery location ↗</button> }
  `,
})
export class DeliveryLocation {
  readonly businessId = input('');
  readonly locations = input<readonly BusinessLocation[]>([]);
  readonly initial = input<DeliveryAddress | null>(null);
  /** Checkout can persist as soon as an API-backed delivery area is chosen. */
  readonly autoSave = input(false);
  readonly selected = output<DeliveryAddress>();
  private readonly api = inject(StorefrontApi);
  private readonly http = inject(HttpClient);
  private readonly platform = inject(PLATFORM_ID);
  private readonly destroy = inject(DestroyRef);
  readonly allAreas = signal<DeliveryArea[]>([]);
  readonly areasLoading = signal(false);
  readonly areasError = signal('');
  readonly city = signal('');
  readonly branchId = signal('');
  readonly areaId = signal('');
  readonly locating = signal(false);
  readonly busy = signal(false);
  readonly confirmed = signal(false);
  readonly error = signal('');
  // The business endpoint may return city IDs while the delivery-area endpoint
  // already returns the public city names. Use both sources so the selector is
  // still usable when city-name enrichment is unavailable.
  readonly cityOptions = computed(() => Array.from(new Set([
    ...this.locations().map((location) => location.cityName?.trim()),
    ...this.allAreas().map((area) => area.cityName?.trim()),
  ].filter((city): city is string => !!city))).sort().map((name) => ({ value: name, label: name })));
  readonly areas = computed(() => this.allAreas().filter((area) => area.cityName.toLowerCase() === this.city().toLowerCase() && (!this.branchId() || area.businessLocationId === this.branchId())));
  readonly branchOptions = computed(() => this.locations().filter((location) => location.cityName?.toLowerCase() === this.city().toLowerCase()).map((location) => ({ value: location.id, label: location.name })).sort((a, b) => a.label.localeCompare(b.label)));
  readonly areaOptions = computed(() => this.areas().map((area) => ({ value: area.id, label: `${area.areaName} — Rs. ${area.deliveryCharges}` })));
  readonly chosen = computed(() => this.areas().find((area) => area.id === this.areaId()));
  private disposed = false;
  private sequence = 0;
  private areaSequence = 0;
  private currentLat: number | null = null;
  private currentLng: number | null = null;

  constructor() {
    effect(() => { const id = this.businessId(); const initialCity = this.locations().find((location) => !!location.cityName)?.cityName || ''; if (isPlatformBrowser(this.platform) && id) void this.loadAreas(id, initialCity); });
    afterNextRender(() => {
      const saved = this.initial();
      if (saved) {
        this.currentLat = saved.lat;
        this.currentLng = saved.lng;
        this.confirmed.set(saved.pinConfirmed === true);
      }
    });
    this.destroy.onDestroy(() => { this.disposed = true; this.sequence++; this.areaSequence++; });
  }

  async loadAreas(id: string, requestedCity = '') {
    if (!id) return undefined;
    const seq = ++this.areaSequence;
    this.areasLoading.set(true); this.areasError.set('');
    try {
      const areas = await this.api.deliveryAreas(id, requestedCity || undefined);
      if (this.disposed || seq !== this.areaSequence) return;
      if (!Array.isArray(areas)) throw new Error();
      this.allAreas.set(areas);
      const saved = this.initial();
      const restored = areas.find((area) => area.id === saved?.deliveryAreaId);
      const savedCity = restored?.cityName || saved?.city || '';
      const businessCity = this.locations().find((location) => location.cityName?.toLowerCase() === savedCity.toLowerCase())?.cityName;
      const areaCity = areas.find((area) => !!area.cityName)?.cityName || '';
      this.city.set(requestedCity || businessCity || areaCity || this.locations().find((location) => !!location.cityName)?.cityName || '');
      this.selectBranch(restored?.businessLocationId);
      this.areaId.set(restored?.id || '');
      return areas;
    } catch { if (seq === this.areaSequence) this.areasError.set('We could not load delivery areas. Please try again.'); return undefined; }
    finally { if (seq === this.areaSequence) this.areasLoading.set(false); }
  }

  changeCity(city: string) { this.city.set(city); this.selectBranch(); this.areaId.set(''); this.error.set(''); void this.loadAreas(this.businessId(), city); }
  changeBranch(branchId: string) { this.branchId.set(branchId); const matching = this.areas(); this.selectArea(matching.length === 1 ? matching[0].id : ''); this.error.set(''); }
  selectArea(areaId: string) {
    this.areaId.set(areaId);
    this.error.set('');
    if (this.autoSave() && areaId) queueMicrotask(() => this.save());
  }
  private selectBranch(preferred = '') { const ids = this.branchOptions().map((option) => option.value); this.branchId.set(ids.length === 1 ? ids[0] : ids.includes(preferred) ? preferred : ''); }
  private normalizeLocationText(value: string) { return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' '); }
  private locationMatch(left: string, right: string) {
    const a = this.normalizeLocationText(left);
    const b = this.normalizeLocationText(right);
    return !!a && !!b && (a === b || a.includes(b) || b.includes(a));
  }

  locate() {
    if (!navigator.geolocation) { this.error.set('Location is unavailable. Choose your city manually.'); return; }
    this.locating.set(true); this.error.set('');
    navigator.geolocation.getCurrentPosition(
      (position) => { if (!this.disposed) { this.locating.set(false); void this.resolveCurrentLocation(position.coords.latitude, position.coords.longitude); } },
      () => { if (!this.disposed) { this.locating.set(false); this.error.set('Location permission was denied or unavailable. Choose your city manually.'); } },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 },
    );
  }

  private async resolveCurrentLocation(lat: number, lng: number) {
    if (this.busy() || this.locating()) return;
    this.busy.set(true); this.error.set(''); const seq = ++this.sequence;
    try {
      const result = await firstValueFrom(this.http.post<{ city: string; area: string }>('/storefront-api/reverse-location', { lat, lng }));
      if (seq !== this.sequence || this.disposed) return;
      const returnedCity = this.normalizeLocationText(result.city);
      const supportedCities = Array.from(new Set([
        ...this.locations().map((location) => location.cityName).filter((value): value is string => !!value),
        ...this.allAreas().map((area) => area.cityName).filter((value): value is string => !!value),
      ]));
      const city = supportedCities.find((candidate) => this.locationMatch(candidate, result.city));
      if (!city) {
        this.city.set(''); this.branchId.set(''); this.areaId.set(''); this.confirmed.set(false);
        this.error.set(`We do not deliver to ${result.city.trim() || 'your current city'}. Please choose a supported city.`);
        return;
      }
      const areas = await this.loadAreas(this.businessId(), city);
      if (seq !== this.sequence || this.disposed) return;
      const cityAreas = (areas ?? []).filter((area) => this.locationMatch(area.cityName, city));
      // Prefer the reverse-geocoded area. If the geocoder uses a slightly
      // different spelling, use containment; when the city has one configured
      // area, selecting it is unambiguous and avoids forcing the customer to
      // repeat a choice the browser already resolved.
      const matched = cityAreas.find((area) => this.locationMatch(area.areaName, result.area))
        ?? (cityAreas.length === 1 ? cityAreas[0] : undefined);
      this.city.set(city); this.selectBranch(matched?.businessLocationId); this.areaId.set(matched?.id || '');
      this.currentLat = lat; this.currentLng = lng; this.confirmed.set(true);
      if (this.autoSave() && matched) queueMicrotask(() => this.save());
      if (!matched) this.error.set('We found your city. Please choose the delivery area.');
    } catch (e) {
      if (seq !== this.sequence || this.disposed) return;
      this.error.set(e instanceof HttpErrorResponse && e.status === 422 ? 'Please choose a location in Pakistan.' : 'We could not identify your current location. Choose your city manually.');
      this.confirmed.set(false);
    } finally { if (!this.disposed) this.busy.set(false); }
  }

  save() {
    const area = this.chosen();
    if (!area || this.busy() || this.locating() || this.areasLoading()) return;
    this.selected.emit({ deliveryAreaId: area.id, lat: this.confirmed() ? this.currentLat : null, lng: this.confirmed() ? this.currentLng : null, pinConfirmed: this.confirmed(), city: area.cityName, area: area.areaName });
  }
}
