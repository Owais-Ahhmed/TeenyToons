import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { CatalogImage } from '../../shared/components/catalog-image';
import { BusinessLogo } from '../../shared/components/business-logo';
import { ProductImageMotion } from '../../shared/animations/product-image-motion';
import { StorefrontStore } from '../../core/state/storefront-store';
import { BUSINESS_CONFIG } from '../../config/business.config';
import { productImage } from '../../core/models/product-image';
import { Product } from '../../core/models/storefront.models';

@Component({
  selector: 'app-retail-products',
  imports: [CurrencyPipe, FormsModule, CatalogImage, BusinessLogo, ProductImageMotion],
  template: `
    <div class="ttn-products-page">
      <header class="ttn-products-header">
        <a class="brand-logo" appBusinessLogo [businessLoaded]="!!store.business()" [logo]="BUSINESS_CONFIG.logo || store.business()?.logo" [businessName]="store.business()?.name || 'Teeney Toons'" [shortCode]="store.business()?.shortCode || BUSINESS_CONFIG.shortCode" href="/"></a>
        <button type="button" class="ttn-products-back" (click)="backHome()">← Back to home</button>
        <label class="ttn-header-search search"><svg class="search-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" stroke="currentColor" stroke-width="1.7"/><path d="m16 16 4 4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg><input aria-label="Search products" placeholder="Search for bags, stationery, Disney, Smiggle & more..." [(ngModel)]="searchText" (keyup.enter)="searchProducts()" /></label>
        <div class="header-actions ttn-header-actions"><button class="ttn-header-action" type="button" (click)="backHome()"><span aria-hidden="true">♡</span> Wishlist</button><button class="ttn-header-action" type="button" (click)="backHome()"><span aria-hidden="true">♙</span> Account</button><button type="button" class="cart-button" (click)="backHome()">Cart <span>{{ store.cart()?.itemCount || 0 }}</span></button></div>
      </header>
      <main class="ttn-products-main">
        <div class="ttn-products-heading"><p class="eyebrow">TEENEY TOONS COLLECTION</p><h1>{{ heading() }}</h1><p>Find something special to make every moment brighter.</p></div>
        @if (store.loading() && !products().length) { <div class="empty-state">Loading products…</div> }
        @else if (products().length) {
          <div class="product-grid ttn-products-grid">
            @for (p of products(); track p.id) {
              <article class="product-card" appProductImageMotion>
                <button class="product-image" type="button" (click)="openProduct(p)" [attr.aria-label]="'View ' + p.name">
                  @if (p.imageUrl) { <img [appCatalogImage]="productImage(p.imageUrl)" [alt]="p.name" width="480" height="360" decoding="async" /> }
                  @else { <span class="image-placeholder">Product image coming soon</span> }
                </button>
                <div class="product-content">@if (p.brandName) { <p class="ttn-product-brand">{{ p.brandName }}</p> }<h3>{{ p.name }}</h3><div class="product-bottom"><div><strong>{{ p.hasVariants ? 'From ' : '' }}{{ p.sellingPrice | currency: 'PKR' : 'Rs. ' : '1.0-2' }}</strong>@if (p.originalPrice && p.originalPrice > p.sellingPrice) { <del>{{ p.originalPrice | currency: 'PKR' : 'Rs. ' : '1.0-2' }}</del> }</div><button class="add-button" type="button" (click)="openProduct(p)" aria-label="View product">+</button></div></div>
              </article>
            }
          </div>
        } @else { <div class="empty-state"><h3>No products found</h3><p>Try another collection.</p><button class="primary" type="button" (click)="backHome()">Back to home</button></div> }
      </main>
    </div>
  `,
})
export class RetailProducts {
  readonly store = inject(StorefrontStore);
  readonly router = inject(Router);
  readonly route = inject(ActivatedRoute);
  readonly BUSINESS_CONFIG = BUSINESS_CONFIG;
  readonly productImage = productImage;
  readonly kind = this.route.snapshot.paramMap.get('kind') || 'all';
  readonly value = this.route.snapshot.paramMap.get('value') || '';
  readonly query = this.route.snapshot.queryParamMap.get('search')?.trim().toLowerCase() || '';
  searchText = '';
  readonly products = computed(() => {
    const all = this.store.products();
    let filtered = all;
    if (this.kind === 'category' && this.value !== 'all') filtered = filtered.filter(p => p.categoryId === this.value);
    if (this.kind === 'character') {
      const term = this.value.toLowerCase();
      filtered = filtered.filter(p => `${p.name} ${p.description ?? ''} ${p.brandName ?? ''} ${p.brandDescription ?? ''}`.toLowerCase().includes(term));
    }
    return this.query ? filtered.filter(p => `${p.name} ${p.description ?? ''}`.toLowerCase().includes(this.query)) : filtered;
  });
  readonly heading = computed(() => {
    if (this.kind === 'character') return this.value;
    if (this.kind === 'category') return this.store.categories().find(c => c.id === this.value)?.name || 'Collection';
    return 'All products';
  });
  constructor() {
    if (!this.store.business()) void this.store.initialize();
  }
  backHome() { void this.router.navigateByUrl('/'); }
  searchProducts() { if (this.searchText.trim()) void this.router.navigate(['/products', 'all'], { queryParams: { search: this.searchText.trim() } }); }
  openProduct(product: Product) {
    void this.router.navigate(['/product', product.slug], { queryParams: { from: this.router.url } });
  }
}
