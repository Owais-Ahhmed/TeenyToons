import { afterNextRender, DestroyRef, Directive, ElementRef, effect, inject, input } from '@angular/core';

/** Start thumbnails before they scroll into view, without downloading the whole menu. */
@Directive({ selector: 'img[appCatalogImage]' })
export class CatalogImage {
  readonly appCatalogImage = input.required<string>();
  readonly imageImmediate = input(false);
  private element = inject<ElementRef<HTMLImageElement>>(ElementRef);
  private destroy = inject(DestroyRef);
  private observer?: IntersectionObserver;
  private ready = false;

  constructor() {
    effect(() => {
      const source = this.appCatalogImage();
      const immediate = this.imageImmediate();
      if (this.ready) this.load(source, immediate);
    });
    afterNextRender(() => {
      this.ready = true;
      this.load(this.appCatalogImage(), this.imageImmediate());
    });
    this.destroy.onDestroy(() => this.observer?.disconnect());
  }

  private load(source: string, immediate: boolean) {
    this.observer?.disconnect();
    const image = this.element.nativeElement;
    image.loading = 'eager';
    image.decoding = 'async';
    const start = () => {
      if (image.getAttribute('src') !== source) image.setAttribute('src', source);
      this.observer?.disconnect();
    };
    if (immediate || typeof IntersectionObserver === 'undefined') { start(); return; }
    this.observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) start();
    }, { rootMargin: '1200px 0px' });
    this.observer.observe(image);
  }
}
