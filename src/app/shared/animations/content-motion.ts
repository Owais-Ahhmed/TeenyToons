import { afterNextRender, DestroyRef, Directive, ElementRef, inject } from '@angular/core';
import { gsap } from 'gsap';

/** Gentle entrances for conditional form fields, cart rows and status messages. */
@Directive({ selector: '[appContentMotion]' })
export class ContentMotion {
  private host = inject(ElementRef<HTMLElement>);
  private destroy = inject(DestroyRef);
  constructor() {
    afterNextRender(() => {
      const root = this.host.nativeElement;
      const query = '.field, .cart-line, .total-row, .form-error, .notice, .success-mark';
      const media = gsap.matchMedia();
      media.add('(prefers-reduced-motion: no-preference)', () => {
        const active = new Set<Element>();
        const observer = new MutationObserver((records) => {
          const targets = new Set<Element>();
          for (const record of records)
            for (const node of record.addedNodes) {
              if (!(node instanceof Element) || node.closest('.leaflet-container')) continue;
              if (node.matches(query)) targets.add(node);
              node.querySelectorAll(query).forEach((el) => targets.add(el));
            }
          const elements = [...targets].filter((el) => el.isConnected);
          if (!elements.length) return;
          elements.forEach((el) => active.add(el));
          gsap.fromTo(
            elements,
            { y: 7, opacity: 0 },
            {
              y: 0,
              opacity: 1,
              duration: 0.26,
              stagger: 0.025,
              ease: 'power2.out',
              clearProps: 'opacity,transform',
              onComplete: () => elements.forEach((el) => active.delete(el)),
            },
          );
        });
        observer.observe(root, { childList: true, subtree: true });
        return () => {
          observer.disconnect();
          for (const el of active) {
            gsap.killTweensOf(el);
            gsap.set(el, { clearProps: 'opacity,transform' });
          }
          active.clear();
        };
      });
      this.destroy.onDestroy(() => media.revert());
    });
  }
}
