import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';
import { paletteFromPixels } from '../models/brand-palette';
@Injectable({ providedIn: 'root' })
export class BrandTheme {
  ready() {
    this.document.documentElement.dataset['brandingReady'] = 'true';
  }
  unavailable() {
    this.document.documentElement.dataset['brandingFailed'] = 'true';
  }
  setBusiness(code: string) {
    if (this.document.documentElement.dataset['businessCode'] !== code) {
      this.reset();
      this.document.documentElement.dataset['businessCode'] = code;
    }
  }
  private document = inject(DOCUMENT);
  private source = '';
  reset() {
    this.source = '';
    for (const key of ['primary', 'dark', 'accent', 'surface'])
      this.document.documentElement.style.removeProperty('--auto-brand-' + key);
  }
  applyLogo(image: HTMLImageElement, source: string) {
    if (source === this.source) return;
    try {
      const canvas = this.document.createElement('canvas');
      canvas.width = 48;
      canvas.height = 48;
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (!context) return;
      context.drawImage(image, 0, 0, 48, 48);
      const palette = paletteFromPixels(context.getImageData(0, 0, 48, 48).data);
      if (!palette) return;
      this.source = source;
      for (const [key, color] of Object.entries(palette))
        this.document.documentElement.style.setProperty('--auto-brand-' + key, color);
    } catch {
      /* A missing or cross-origin logo leaves the configured client theme intact. */
    }
  }
}
