import { afterNextRender, DestroyRef, Directive, inject } from '@angular/core';
import Lenis from 'lenis';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

@Directive({ selector: '[appSmoothScroll]' })
export class SmoothScroll {
  private destroy = inject(DestroyRef);
  constructor() {
    afterNextRender(() => {
      gsap.registerPlugin(ScrollTrigger);
      const media = gsap.matchMedia();
      media.add('(prefers-reduced-motion: no-preference)', () => {
        const lenis = new Lenis({
          autoRaf: false,
          smoothWheel: true,
          syncTouch: false,
          lerp: 0.09,
          anchors: true,
          prevent: node => !!node.closest('dialog, .select-options, .cart-suggestions-track, .category-nav, .leaflet-container'),
        });
        lenis.on('scroll', ScrollTrigger.update);
        const tick = (time: number) => lenis.raf(time * 1000);
        gsap.ticker.add(tick);
        let blocked = false;
        const syncDialogs = () => {
          const open = !!document.querySelector('dialog[open]');
          if (open === blocked) return;
          blocked = open;
          if (open) lenis.stop(); else lenis.start();
        };
        const observer = new MutationObserver(syncDialogs);
        observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['open'] });
        syncDialogs();
        return () => { observer.disconnect(); gsap.ticker.remove(tick); lenis.destroy(); };
      });
      this.destroy.onDestroy(() => media.revert());
    });
  }
}
