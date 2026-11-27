import { isPlatformBrowser } from '@angular/common';
import { Component, PLATFORM_ID, computed, effect, inject, input, signal } from '@angular/core';
import { environment } from '../../../environments/environment';
import { BrandTheme } from '../../core/state/brand-theme';
@Component({
  selector: 'a[appBusinessLogo]',
  host: {
    '[style.background-image]': 'background()',
    '[attr.aria-label]': 'businessName()+" home"',
  },
  template: `@if (!loaded()) {
    <span class="brand-fallback"
      ><strong>{{ shortCode() || 'Kitchen' }}</strong
      ><small>{{ businessName() }}</small></span
    >
  }`,
})
export class BusinessLogo {
  readonly logo = input<string | null | undefined>();
  readonly businessLoaded = input(false);
  readonly businessName = input('Your restaurant');
  readonly shortCode = input('');
  readonly loaded = signal('');
  readonly background = computed(() =>
    this.loaded() ? `url(${JSON.stringify(this.loaded())})` : 'none',
  );
  private platform = inject(PLATFORM_ID);
  private theme = inject(BrandTheme);
  constructor() {
    effect((cleanup) => {
      this.loaded.set('');
      const value = this.logo();
      if (!isPlatformBrowser(this.platform)) return;
      // Configured storefront branding should load immediately, even before
      // the business API response arrives. Keep the business-loaded flag for
      // API-provided logos, but do not let it block a local configured logo.
      if (!this.businessLoaded() && !value) return;
      this.theme.setBusiness(this.shortCode());
      if (!value) {
        this.theme.reset();
        this.theme.ready();
        return;
      }
      let url: URL;
      try {
        url = new URL(
          value,
          value.startsWith('/')
            ? document.baseURI
            : new URL(environment.apiBaseUrl).origin,
        );
        if (!['http:', 'https:'].includes(url.protocol)) { this.theme.ready(); return; }
      } catch {
        this.theme.ready();
        return;
      }
      // Show configured branding while a slow logo request completes.
      const readyTimer = setTimeout(() => this.theme.ready(), 1500);
      const image = new Image();
      image.onload = () => {
        clearTimeout(readyTimer);
        if (image.naturalWidth > 0) {
          this.loaded.set(url.href);
          this.theme.applyLogo(image, url.href);
        }
        this.theme.ready();
      };
      image.onerror = () => { clearTimeout(readyTimer); this.loaded.set(''); this.theme.ready(); };
      image.src = url.href;
      cleanup(() => {
        clearTimeout(readyTimer);
        image.onload = null;
        image.onerror = null;
      });
    });
  }
}
