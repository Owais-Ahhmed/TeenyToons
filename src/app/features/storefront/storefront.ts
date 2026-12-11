import { readRecentOrders } from '../tracking/recent-orders';
import { CatalogImage } from '../../shared/components/catalog-image';
import { afterNextRender, Component, computed, DestroyRef, effect, inject, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { gsap } from 'gsap';
import { StorefrontStore } from '../../core/state/storefront-store';
import { BUSINESS_CONFIG } from '../../config/business.config';
import { Product, CatalogVariant } from '../../core/models/storefront.models';
import { Modal } from '../../shared/components/modal';
import { PREVIEW_PRODUCTS } from '../catalog/preview-data';
import { PlaceOrder } from '../checkout/place-order';
import { Account } from '../account/account';
import { Reveal } from '../../shared/animations/reveal';
import { DeliveryLocation } from '../fulfillment/delivery-location';
import { DeliveryAddress } from '../../config/delivery-areas.config';
import { HeroSlider } from './hero-slider';
import { ThemeSelect } from '../../shared/components/theme-select';
import { CartFlight } from '../../shared/animations/cart-flight';
import { BusinessLogo } from '../../shared/components/business-logo';
import { OrderTracking } from '../tracking/order-tracking';
import { productImage } from '../../core/models/product-image';
import { ProductImageMotion } from '../../shared/animations/product-image-motion';
import { FoodBackdrop } from '../../shared/components/food-backdrop';
import { Router } from '@angular/router';
@Component({
  selector: 'app-storefront',
  imports: [
    CurrencyPipe,
    FormsModule,
    Modal,
    PlaceOrder,
    Account,
    Reveal,
    ProductImageMotion,
    CatalogImage,
    FoodBackdrop,
    DeliveryLocation,
    HeroSlider,
    ThemeSelect,
    BusinessLogo,
    OrderTracking,
  ],
  templateUrl: './storefront.html',
})
export class Storefront {
  readonly productImage = productImage;
  readonly cartSuggestions = computed(() => {
    const inCart = new Set(this.store.cart()?.items.map(item => item.ecommerceProductId) ?? []);
    const popular = this.store.popularProducts();
    return (popular.length ? popular : this.store.products()).filter(p => !inCart.has(p.id) && p.isAvailable !== false).slice(0, 8);
  });
  cartProduct(id: string) {
    const item = this.store.cart()?.items.find(item => item.ecommerceProductId === id);
    return [...this.store.products(), ...this.store.popularProducts()].find(p =>
      p.id === id || p.variants?.some(v => v.ecommerceProductId === id) || (!!item?.productId && p.productId === item.productId));
  }
  addMoreItems() {
    this.panel.set(null);
    this.browse();
  }
  scrollSuggestions(direction: number) {
    document.querySelector('.cart-suggestions-track')?.scrollBy({ left: direction * 240, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  }
  readonly store = inject(StorefrontStore);
  readonly panel = signal<'fulfillment' | 'cart' | 'checkout' | 'account' | 'tracking' | null>(
    null,
  );
  readonly checkoutAfterFulfillment = signal(false);
  readonly selected = signal<Product | null>(null);
  readonly quantity = signal(1);
  readonly variants = signal<CatalogVariant[]>([]);
  readonly selectedVariant = signal<CatalogVariant | null>(null);
  readonly optionsLoading = signal(false);
  readonly optionsError = signal('');
  readonly selectedPrice = computed(() => this.selectedVariant()?.sellingPrice ?? this.selected()?.sellingPrice ?? 0);
  private productRequest = 0;
  readonly addingFlight = signal(false);
  private cartFlight = inject(CartFlight);
  private router = inject(Router);
  readonly pickupOptions = computed(() =>
    this.store.locations().map((l) => ({ value: l.id, label: `${l.name} — ${l.address}` })),
  );
  readonly search = signal('');
  readonly characterFilter = signal('');
  readonly retailCollection = signal(false);
  readonly category = signal('all');
  readonly showTop = signal(false);
  readonly draftMode = signal<'delivery' | 'pickup'>('delivery');
  readonly draftLocation = signal('');
  readonly config = BUSINESS_CONFIG;
  private destroyRef = inject(DestroyRef);
  readonly visible = computed(() =>
    this.store
      .products()
      .filter(
        (p) =>
          `${p.name} ${p.description ?? ''}`.toLowerCase().includes(this.search().toLowerCase()) &&
          (!this.characterFilter() || `${p.name} ${p.description ?? ''} ${p.brandName ?? ''} ${p.brandDescription ?? ''}`.toLowerCase().includes(this.characterFilter().toLowerCase())),
      ),
  );
  // TTN shortcuts are driven exclusively by the selected branch catalog response.
  // No client-side category names or images are hardcoded here.
  readonly shortcutCategories = computed(() =>
    [...this.store.categories()]
      .filter(category => !!category.id && !!category.name)
      .sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0))
      .slice(0, 8),
  );
  readonly characterCards = computed(() => {
    const cards = new Map<string, Product>();
    for (const product of this.store.products()) {
      const name = product.brandName?.trim();
      if (name && !cards.has(name)) cards.set(name, product);
    }
    return [...cards].map(([name, product]) => ({ name, product }));
  });
  readonly categorySections = computed(() => {
    const products = this.visible();
    const categories = [...this.store.categories()].sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0));
    const sections = categories.map(category => {
      const items = products.filter(p => p.categoryId === category.id);
      return { id: category.id, name: category.name, products: items,
        image: category.imageUrl || items.find(p => p.imageUrl)?.imageUrl };
    }).filter(section => section.products.length);
    const known = new Set(categories.map(c => c.id));
    const remaining = products.filter(p => !p.categoryId || !known.has(p.categoryId));
    if (remaining.length) sections.push({ id: 'other', name: categories.length ? 'More favourites' : 'Our menu', products: remaining, image: remaining.find(p => p.imageUrl)?.imageUrl });
    return sections;
  });
  constructor() {
    effect(() => {
      const locations = this.store.locations();
      const current = this.draftLocation();
      if (locations.length === 1) this.draftLocation.set(locations[0].id);
      else if (current && !locations.some((location) => location.id === current)) this.draftLocation.set('');
    });
    afterNextRender(() => {
      const hasRecentOrders = readRecentOrders(BUSINESS_CONFIG.shortCode).length > 0;
      if (!hasRecentOrders && !BUSINESS_CONFIG.retail) this.panel.set('fulfillment');
      void this.store.initialize().then(() => {
        if (this.store.business() && hasRecentOrders) this.panel.set('tracking');
        else if (this.store.business() && this.panel() === null && !BUSINESS_CONFIG.retail) this.panel.set('fulfillment');
      });
      const context = gsap.context(() => {
        if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
          gsap.from('.reveal', {
            y: 24,
            opacity: 0,
            stagger: 0.12,
            duration: 0.8,
            ease: 'power2.out',
            clearProps: 'all',
          });
      });
      this.destroyRef.onDestroy(() => context.revert());
      const onScroll = () => {
        this.showTop.set(window.scrollY > 560);
        const nav = document.querySelector<HTMLElement>('.category-nav');
        const threshold = (nav?.getBoundingClientRect().bottom ?? 0) + 24;
        let active = 'all';
        for (const section of Array.from(document.querySelectorAll<HTMLElement>('.category-products'))) {
          if (section.getBoundingClientRect().top <= threshold) active = section.dataset['category'] || active;
        }
        this.category.set(active);
      };
      window.addEventListener('scroll', onScroll, { passive: true });
      onScroll();
      this.destroyRef.onDestroy(() => window.removeEventListener('scroll', onScroll));
    });
  }
  goToCategory(id: string) {
    if (this.config.retail) {
      void this.router.navigate(['/products', 'category', id]);
      return;
    }
    this.category.set(id);
    if (id === 'all') {
      document.getElementById('menu')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    document.querySelector<HTMLElement>(`.category-products[data-category="${CSS.escape(id)}"]`)
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  selectCharacter(name: string) {
    if (this.config.retail) {
      void this.router.navigate(['/products', 'character', name]);
      return;
    }
    this.retailCollection.set(true);
    this.characterFilter.set(this.characterFilter() === name ? '' : name);
    this.category.set('all');
    document.getElementById('menu')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  showRetailHome() {
    this.retailCollection.set(false);
    this.characterFilter.set('');
    this.category.set('all');
    this.search.set('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  closeOtherRetailMenus(event: Event) {
    const current = event.target as HTMLDetailsElement | null;
    if (!current?.open) return;
    document.querySelectorAll<HTMLDetailsElement>('.ttn-retail-menu details[open]').forEach(menu => {
      if (menu !== current) menu.removeAttribute('open');
    });
  }
  goToTop() {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  focusSearch() {
    const input = document.getElementById('menu-search') as HTMLInputElement | null;
    input?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.setTimeout(() => input?.focus(), 350);
  }
  discountLabel(product: Product): string | null {
    const original = Number(product.originalPrice ?? 0);
    const selling = Number(product.sellingPrice ?? 0);
    const difference = original > selling ? original - selling : 0;
    const value = Number(product.discountValue ?? product.discountPercentage ?? product.discountAmount ?? 0);
    const type = String(product.discountType ?? '').toLowerCase();
    const percentage = type.includes('percent') || type === '%' || (!type && product.discountPercentage != null);
    if (percentage) {
      const percent = value > 0 ? value : (original > 0 ? difference / original * 100 : 0);
      return percent > 0 ? `${Math.round(percent)}% OFF` : null;
    }
    const flat = value > 0 ? value : difference;
    return flat > 0 ? `PKR ${Math.round(flat).toLocaleString()} OFF` : null;
  }
  preview() {
    this.panel.set(null);
    this.store.cart.set(null);
    this.store.preview.set(true);
    this.store.error.set('');
    this.store.products.set(PREVIEW_PRODUCTS);
    this.store.categories.set([
      { id: 'burgers', name: 'Burgers' },
      { id: 'pasta', name: 'Pasta' },
      { id: 'pizza', name: 'Pizza' },
      { id: 'sides', name: 'Sides' },
    ]);
  }
  async choose() {
    if (this.store.loading() || this.store.busy()) return;
    const location = this.draftLocation();
    if (!location) return;
    const continueToCheckout = this.checkoutAfterFulfillment();
    this.panel.set(null);
    this.category.set('all');
    this.search.set('');
    await this.store.select('pickup', location);
    if (continueToCheckout && this.store.catalogLoaded()) {
      this.checkoutAfterFulfillment.set(false);
      this.panel.set('checkout');
    }
  }
  beginCheckout() {
    // Checkout owns fulfillment selection now, so customers can complete the
    // order in one screen without being interrupted by the location modal.
    this.checkoutAfterFulfillment.set(false);
    this.panel.set('checkout');
  }
  async openProduct(p: Product, loadedDetail?: Product) {
    const request = ++this.productRequest;
    this.quantity.set(1);
    this.variants.set([]);
    this.selectedVariant.set(null);
    this.optionsError.set('');
    this.optionsLoading.set(!this.store.preview());
    this.selected.set(p);
    if (!this.store.preview()) {
      try {
        const product = loadedDetail ?? await this.store.api.product(
          p.slug,
          this.store.business()!.id,
          this.store.locationId(),
        );
        const variants = product.variants ?? [];
        if (this.selected()?.id !== p.id || request !== this.productRequest) return;
        this.selected.set(product);
        this.variants.set(variants);
      } catch (e) {
        if (request === this.productRequest) this.optionsError.set('Unable to load product options. Please reopen the product to try again.');
      } finally {
        if (request === this.productRequest) this.optionsLoading.set(false);
      }
    }
  }
  async quickAdd(product: Product) {
    if (this.store.busy()) return;
    try {
      const detail = await this.store.api.product(product.slug, this.store.business()!.id, this.store.locationId());
      if (detail.hasVariants) { this.panel.set(null); await this.openProduct(product, detail); }
      else await this.store.add(detail, 1);
    } catch (e) { this.store.fail(e); }
  }
  async deliverySelected(address: DeliveryAddress) {
    const continueToCheckout = this.checkoutAfterFulfillment();
    this.store.setDeliveryAddress(address);
    this.panel.set(null);
    this.category.set('all');
    this.search.set('');
    await this.store.useDelivery(true);
    if (continueToCheckout && this.store.catalogLoaded()) {
      this.checkoutAfterFulfillment.set(false);
      this.panel.set('checkout');
    }
  }
  async changeFulfillment(mode: 'delivery' | 'pickup') {
    this.draftMode.set(mode);
    if (
      mode === 'delivery' &&
      this.store.deliveryAddress()?.deliveryAreaId &&
      !this.store.loading()
    )
      await this.store.useDelivery();
  }
  async add(event: Event) {
    const p = this.selected();
    if (!p || this.addingFlight() || this.optionsLoading() || this.optionsError() || (p.hasVariants && !this.selectedVariant())) return;
    const origin = document.querySelector('.detail-image') || (event.currentTarget as HTMLElement);
    const source = origin.getBoundingClientRect();
    this.addingFlight.set(true);
    try {
      if (await this.store.add(p, this.quantity(), this.selectedVariant() ?? undefined)) {
        this.selected.set(null);
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
        const cart = document.querySelector<HTMLElement>('.cart-button');
        if (cart) await this.cartFlight.fly(source, p.imageUrl, p.name, cart);
      }
    } finally {
      this.addingFlight.set(false);
    }
  }
  imageError(e: Event) {
    (e.target as HTMLImageElement).style.visibility = 'hidden';
  }
  browse() {
    if (this.config.retail) {
      void this.router.navigate(['/products', 'all']);
      return;
    }
    document.getElementById('menu')?.scrollIntoView({
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  }
}
