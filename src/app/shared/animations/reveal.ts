import { afterNextRender, DestroyRef, Directive, ElementRef, inject } from '@angular/core';
import { gsap } from 'gsap';

@Directive({ selector: '[appReveal]' })
export class Reveal {
  private element = inject(ElementRef<HTMLElement>);
  private destroy = inject(DestroyRef);
  constructor() {
    afterNextRender(() => {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const element = this.element.nativeElement;
      const context = gsap.context(() => gsap.set(element, { y: 22, opacity: 0 }));
      // Viewport observation remains correct when category filtering changes layout.
      const observer = new IntersectionObserver(entries => {
        if (!entries.some(entry => entry.isIntersecting)) return;
        observer.disconnect();
        gsap.to(element, { y: 0, opacity: 1, duration: 0.3, ease: 'power2.out', clearProps: 'all' });
      }, { rootMargin: '180px 0px' });
      observer.observe(element);
      this.destroy.onDestroy(() => { observer.disconnect(); gsap.killTweensOf(element); context.revert(); });
    });
  }
}
