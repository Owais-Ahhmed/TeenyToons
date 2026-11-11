import {
  afterNextRender,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { PLATFORM_ID } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import type { Map as LeafletMap, CircleMarker } from 'leaflet';
import { DELIVERY_CITIES, DeliveryAddress } from '../../config/delivery-areas.config';
import { DeliveryArea } from '../../core/models/storefront.models';
import { StorefrontApi } from '../../core/api/storefront-api';
import { ThemeSelect } from '../../shared/components/theme-select';
@Component({
  selector: 'app-delivery-location',
  imports: [ThemeSelect],
  template: `
    <p class="muted">Choose your city and a delivery area served by this restaurant.</p>
    <div #map class="delivery-map" role="region" aria-label="Delivery location map"></div>
    <p class="map-credit">
      Map ©
      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener"
        >OpenStreetMap contributors</a
      >
      · City lookup by Photon
    </p>
    <div class="map-actions">
      <button
        class="text-button"
        type="button"
        (click)="locate()"
        [disabled]="locating() || busy()"
      >
        {{ locating() ? 'Finding you…' : '⌖ Use my current location' }}</button
      ><button
        class="primary"
        type="button"
        (click)="confirmPin()"
        [disabled]="busy() || locating() || !ready()"
      >
        {{ busy() ? 'Finding city…' : 'Confirm map pin' }}
      </button>
    </div>
    <p class="map-privacy">
      Confirming a pin shares its coordinates with Photon to identify your city. Current location
      requires your browser’s permission.
    </p>
    @if (error()) {
      <p role="alert" class="form-error">{{ error() }}</p>
    }
    @if (areasLoading()) {
      <p role="status" class="muted">Loading delivery areas…</p>
    }
    @if (areasError()) {
      <p role="alert" class="form-error">{{ areasError() }}</p>
      <button type="button" class="text-button" (click)="loadAreas(businessId())">
        Retry delivery areas
      </button>
    }
    <app-theme-select
      label="City"
      [value]="city()"
      [options]="cityOptions()"
      placeholder="Choose a city"
      (valueChange)="changeCity($event)"
    />
    @if (branchOptions().length > 1) {
      <app-theme-select
        label="Delivery branch"
        [value]="branchId()"
        [options]="branchOptions()"
        placeholder="Choose a delivery branch"
        (valueChange)="changeBranch($event)"
      />
    }
    <app-theme-select
      label="Delivery area"
      [value]="areaId()"
      [options]="areaOptions()"
      placeholder="Choose a delivery area"
      (valueChange)="areaId.set($event)"
    />
    @if (!areasLoading() && !areasError() && !areas().length) {
      <p class="notice">
        No delivery areas are available for this city. Choose another city or use pickup.
      </p>
    }
    @if (chosen(); as area) {
      <section class="pickup-summary">
        <small>DELIVERED BY</small><strong>{{ area.branchName }}</strong>
        <p>{{ area.areaName }}, {{ area.cityName }}</p>
        <p>Delivery charge: Rs. {{ area.deliveryCharges }}</p>
      </section>
    }
    <button
      class="primary full"
      type="button"
      (click)="save()"
      [disabled]="!chosen() || busy() || locating() || areasLoading()"
    >
      Save delivery location ↗
    </button>
  `,
})
export class DeliveryLocation {
  readonly businessId = input('');
  readonly initial = input<DeliveryAddress | null>(null);
  readonly selected = output<DeliveryAddress>();
  private api = inject(StorefrontApi);
  private http = inject(HttpClient);
  private platform = inject(PLATFORM_ID);
  private destroy = inject(DestroyRef);
  private host = viewChild.required<ElementRef<HTMLElement>>('map');
  readonly allAreas = signal<DeliveryArea[]>([]);
  readonly areasLoading = signal(false);
  readonly areasError = signal('');
  readonly city = signal('');
  readonly branchId = signal('');
  readonly areaId = signal('');
  readonly ready = signal(false);
  readonly locating = signal(false);
  readonly busy = signal(false);
  readonly confirmed = signal(false);
  readonly error = signal('');
  readonly cityOptions = computed(() =>
    Array.from(new Set(this.allAreas().map((a) => a.cityName)))
      .sort()
      .map((name) => ({ value: name, label: name })),
  );
  readonly areas = computed(() =>
    this.allAreas().filter((a) =>
      a.cityName.toLowerCase() === this.city().toLowerCase() &&
      (!this.branchId() || a.businessLocationId === this.branchId()),
    ),
  );
  readonly branchOptions = computed(() => {
    const branches = new Map<string, string>();
    this.allAreas()
      .filter((a) => a.cityName.toLowerCase() === this.city().toLowerCase())
      .forEach((a) => branches.set(a.businessLocationId, a.branchName));
    return [...branches]
      .sort((a, b) => a[1].localeCompare(b[1]))
      .map(([value, label]) => ({ value, label }));
  });
  readonly areaOptions = computed(() =>
    this.areas().map((a) => ({ value: a.id, label: `${a.areaName} — Rs. ${a.deliveryCharges}` })),
  );
  readonly chosen = computed(() => this.areas().find((a) => a.id === this.areaId()));
  private map?: LeafletMap;
  private pin?: CircleMarker;
  private lat = 24.8607;
  private lng = 67.0011;
  private disposed = false;
  private sequence = 0;
  private areaSequence = 0;
  constructor() {
    effect(() => {
      const id = this.businessId();
      if (isPlatformBrowser(this.platform) && id) void this.loadAreas(id);
    });
    afterNextRender(() => {
      const saved = this.initial();
      if (saved) {
        const center = DELIVERY_CITIES.find((c) => c.name === saved.city);
        this.lat = saved.lat ?? center?.lat ?? this.lat;
        this.lng = saved.lng ?? center?.lng ?? this.lng;
        this.confirmed.set(
          typeof saved.lat === 'number' &&
            typeof saved.lng === 'number' &&
            saved.pinConfirmed !== false,
        );
      }
      void this.setup();
    });
    this.destroy.onDestroy(() => {
      this.disposed = true;
      this.sequence++;
      this.areaSequence++;
      this.map?.remove();
    });
  }
  async loadAreas(id: string) {
    if (!id) return;
    const seq = ++this.areaSequence;
    this.areasLoading.set(true);
    this.areasError.set('');
    try {
      const areas = await this.api.deliveryAreas(id);
      if (this.disposed || seq !== this.areaSequence) return;
      if (!Array.isArray(areas)) throw new Error();
      this.allAreas.set(areas);
      const saved = this.initial();
      const restored = areas.find((a) => a.id === saved?.deliveryAreaId);
      this.city.set(restored?.cityName || areas[0]?.cityName || '');
      this.selectBranch(restored?.businessLocationId);
      this.areaId.set(restored?.id || '');
      const center = DELIVERY_CITIES.find((c) => c.name === this.city());
      if (center && !restored) this.move(center.lat, center.lng);
    } catch {
      if (seq === this.areaSequence)
        this.areasError.set('We could not load delivery areas. Please try again.');
    } finally {
      if (seq === this.areaSequence) this.areasLoading.set(false);
    }
  }
  private async setup() {
    try {
      const imported = await import('leaflet');
      const L =
        (imported as typeof import('leaflet') & { default?: typeof import('leaflet') }).default ??
        imported;
      if (this.disposed) return;
      this.map = L.map(this.host().nativeElement, { scrollWheelZoom: false }).setView(
        [this.lat, this.lng],
        12,
      );
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '© OpenStreetMap contributors',
      }).addTo(this.map);
      this.pin = L.circleMarker([this.lat, this.lng], {
        radius: 10,
        color: '#fff',
        weight: 3,
        fillColor:
          getComputedStyle(this.host().nativeElement).getPropertyValue('--brand-primary').trim() ||
          '#426247',
        fillOpacity: 1,
      }).addTo(this.map);
      this.map.on('click', (e) => this.move(e.latlng.lat, e.latlng.lng));
      this.map.on('moveend', () => {
        const center = this.map!.getCenter();
        if (
          Math.abs(center.lat - this.lat) < 0.000001 &&
          Math.abs(center.lng - this.lng) < 0.000001
        )
          return;
        this.lat = center.lat;
        this.lng = center.lng;
        this.pin?.setLatLng(center);
        this.confirmed.set(false);
        this.sequence++;
      });
      this.ready.set(true);
      const observer = new ResizeObserver(() => this.map?.invalidateSize());
      observer.observe(this.host().nativeElement);
      this.destroy.onDestroy(() => observer.disconnect());
    } catch {
      this.error.set('The map is unavailable. You can still choose a delivery area.');
    }
  }
  private move(lat: number, lng: number) {
    this.lat = lat;
    this.lng = lng;
    this.pin?.setLatLng([lat, lng]);
    this.map?.panTo([lat, lng]);
    this.confirmed.set(false);
    this.sequence++;
  }
  changeCity(city: string) {
    this.city.set(city);
    this.selectBranch();
    this.areaId.set('');
    this.error.set('');
    const center = DELIVERY_CITIES.find((c) => c.name === city);
    if (center) this.move(center.lat, center.lng);
  }
  changeBranch(branchId: string) {
    this.branchId.set(branchId);
    const matching = this.areas();
    this.areaId.set(matching.length === 1 ? matching[0].id : '');
    this.error.set('');
  }
  private selectBranch(preferred = '') {
    const ids = [...new Set(
      this.allAreas()
        .filter((a) => a.cityName.toLowerCase() === this.city().toLowerCase())
        .map((a) => a.businessLocationId),
    )];
    this.branchId.set(ids.length === 1 ? ids[0] : ids.includes(preferred) ? preferred : '');
  }
  locate() {
    if (!navigator.geolocation) {
      this.error.set('Location is unavailable. Choose your city manually.');
      return;
    }
    this.locating.set(true);
    this.error.set('');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (this.disposed) return;
        this.locating.set(false);
        this.move(position.coords.latitude, position.coords.longitude);
        this.map?.setZoom(15);
        void this.confirmPin();
      },
      () => {
        if (this.disposed) return;
        this.locating.set(false);
        this.error.set('Location permission was denied or unavailable. Choose your city manually.');
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 },
    );
  }
  async confirmPin() {
    if (this.busy() || this.locating()) return;
    this.busy.set(true);
    this.error.set('');
    const seq = ++this.sequence;
    try {
      const result = await firstValueFrom(
        this.http.post<{ city: string; area: string }>('/storefront-api/reverse-location', {
          lat: this.lat,
          lng: this.lng,
        }),
      );
      if (seq !== this.sequence || this.disposed) return;
      const normalizedCity =
        DELIVERY_CITIES.find((c) => result.city.toLowerCase().includes(c.name.toLowerCase()))
          ?.name || result.city;
      const city = this.allAreas().find(
        (a) => a.cityName.toLowerCase() === normalizedCity.toLowerCase(),
      )?.cityName;
      if (!city) {
        this.error.set('Your current location is outside the available delivery cities. Choose a city manually.');
        this.confirmed.set(false);
        return;
      }
      const matched = this.allAreas().find(
        (a) => a.cityName.toLowerCase() === city.toLowerCase() &&
          a.areaName.toLowerCase().trim() === result.area.toLowerCase().trim(),
      );
      this.city.set(city);
      this.selectBranch(matched?.businessLocationId);
      this.areaId.set(matched?.id || '');
      this.confirmed.set(true);
    } catch (e) {
      if (seq !== this.sequence || this.disposed) return;
      this.error.set(
        e instanceof HttpErrorResponse && e.status === 422
          ? 'Please choose a location in Pakistan.'
          : 'We could not identify this pin. Choose your city and delivery area manually.',
      );
      this.confirmed.set(false);
    } finally {
      if (!this.disposed) this.busy.set(false);
    }
  }
  save() {
    const area = this.chosen();
    if (!area || this.busy() || this.locating() || this.areasLoading()) return;
    this.selected.emit({
      deliveryAreaId: area.id,
      lat: this.confirmed() ? this.lat : null,
      lng: this.confirmed() ? this.lng : null,
      pinConfirmed: this.confirmed(),
      city: area.cityName,
      area: area.areaName,
    });
  }
}
