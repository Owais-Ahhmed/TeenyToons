import { CurrencyPipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { CatalogImage } from '../../shared/components/catalog-image';
import { BusinessLogo } from '../../shared/components/business-logo';
import { StorefrontStore } from '../../core/state/storefront-store';
import { BUSINESS_CONFIG } from '../../config/business.config';
import { Product } from '../../core/models/storefront.models';
import { productImage } from '../../core/models/product-image';

@Component({
  selector: 'app-retail-product-detail',
  imports: [CurrencyPipe, CatalogImage, BusinessLogo],
  template: `
    <div class="ttn-product-detail-page">
      <header class="ttn-products-header"><a class="brand-logo" appBusinessLogo [businessLoaded]="!!store.business()" [logo]="BUSINESS_CONFIG.logo || store.business()?.logo" [businessName]="store.business()?.name || 'Teeney Toons'" [shortCode]="store.business()?.shortCode || BUSINESS_CONFIG.shortCode" href="/"></a><button class="ttn-products-back" type="button" (click)="back()">← Back to products</button><button class="cart-button" type="button" (click)="backHome()">Cart <span>{{ store.cart()?.itemCount || 0 }}</span></button></header>
      <main class="ttn-product-detail-main">
        @if (loading()) { <div class="empty-state">Loading product…</div> }
        @else if (product(); as p) {
          <button class="ttn-detail-back" type="button" (click)="back()">← Back to collection</button>
          <article class="ttn-detail-card"><div class="ttn-detail-gallery"><div class="ttn-detail-image">@if (selectedImage()) { <img [appCatalogImage]="productImage(selectedImage(), 960)" [imageImmediate]="true" [alt]="p.name" /> } @else { <span class="ttn-detail-placeholder">Product image coming soon</span> }</div>@if (gallery().length > 1) { <div class="ttn-detail-thumbnails" aria-label="Product images">@for (image of gallery(); track image) { <button type="button" [class.active]="selectedImage() === image" (click)="selectImage(image)" aria-label="View product image"><img [appCatalogImage]="productImage(image, 240)" [alt]="p.name" /></button> }</div> }</div><div class="ttn-detail-copy"><p class="eyebrow">TEENEY TOONS COLLECTION</p>@if (p.brandName) { <p class="ttn-detail-brand">{{ p.brandName }}</p> }<h1>{{ p.name }}</h1><div class="ttn-detail-price"><strong>{{ p.sellingPrice | currency: 'PKR' : 'Rs. ' : '1.0-2' }}</strong>@if (p.originalPrice && p.originalPrice > p.sellingPrice) { <del>{{ p.originalPrice | currency: 'PKR' : 'Rs. ' : '1.0-2' }}</del> }</div><p>{{ p.description || 'A playful pick made for little moments and big smiles.' }}</p>@if (p.brandDescription) { <p class="ttn-detail-brand-description">{{ p.brandDescription }}</p> }<button class="primary" type="button" (click)="addToCart()" [disabled]="store.busy()">{{ added() ? 'Added to cart ✓' : 'Add to cart →' }}</button>@if (message()) { <p class="notice">{{ message() }}</p> }</div></article>
        } @else { <div class="empty-state"><h3>Product unavailable</h3><button class="primary" type="button" (click)="back()">Back to products</button></div> }
      </main>
    </div>
  `,
})
export class RetailProductDetail {
  readonly store = inject(StorefrontStore);
  readonly route = inject(ActivatedRoute);
  readonly router = inject(Router);
  readonly BUSINESS_CONFIG = BUSINESS_CONFIG;
  readonly productImage = productImage;
  readonly product = signal<Product | null>(null);
  readonly gallery = signal<string[]>([]);
  readonly selectedImage = signal('');
  readonly added = signal(false);
  readonly message = signal('');
  readonly loading = signal(true);
  constructor() { void this.load(); }
  private async load() {
    try {
      if (!this.store.business()) await this.store.initialize();
      const slug = this.route.snapshot.paramMap.get('slug');
      if (!slug || !this.store.business() || !this.store.locationId()) return;
      const detail = await this.store.api.product(slug, this.store.business()!.id, this.store.locationId());
      this.product.set(detail);
      const gallery = (detail.imageUrls ?? [])
        .filter((url): url is string => typeof url === 'string' && !!url.trim())
        .map(url => url.trim());
      const images = Array.from(new Set([
        ...(detail.imageUrl ? [detail.imageUrl] : []),
        ...gallery,
      ]));
      this.gallery.set(images);
      this.selectedImage.set(images[0] ?? '');
    } finally { this.loading.set(false); }
  }
  back() {
    const from = this.route.snapshot.queryParamMap.get('from');
    void this.router.navigateByUrl(from?.startsWith('/products/') ? from : '/products/all');
  }
  backHome() { void this.router.navigateByUrl('/'); }
  selectImage(image: string) { this.selectedImage.set(image); }
  async addToCart() {
    const product = this.product();
    if (!product) return;
    const variant = product.hasVariants ? product.variants?.find(item => item.isAvailable !== false) : undefined;
    if (product.hasVariants && !variant) { this.message.set('Please choose an available product option.'); return; }
    if (await this.store.add(product, 1, variant)) { this.added.set(true); this.message.set(''); }
  }
}
