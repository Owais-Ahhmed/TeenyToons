import { afterNextRender, Component, DestroyRef, ElementRef, inject } from '@angular/core';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

@Component({
  selector: 'app-food-backdrop',
  host: { 'aria-hidden': 'true', 'class': 'food-backdrop' },
  template: `
    <svg class="food-vector food-gift" viewBox="0 0 120 120" fill="none"><g stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M18 48h84v57H18zM12 34h96v18H12zM60 34v71M60 34c-18 0-27-7-27-16 0-7 7-10 14-6 7 4 13 13 13 22Zm0 0c18 0 27-7 27-16 0-7-7-10-14-6-7 4-13 13-13 22Z"/></g></svg>
    <svg class="food-vector food-star" viewBox="0 0 120 120" fill="none"><path d="m60 12 11 34 36 1-28 22 10 35-29-20-30 20 11-35-28-22 36-1 11-34Z" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/></svg>
    <svg class="food-vector food-pencil" viewBox="0 0 120 120" fill="none"><g stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m24 91 5-20 55-55 20 20-55 55-20 5Z"/><path d="m72 29 20 20M31 71l20 20M18 104l14-3"/></g></svg>
    <svg class="food-vector food-bow" viewBox="0 0 120 120" fill="none"><g stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M59 55C45 19 10 24 14 47c3 18 27 20 45 8M61 55c14-36 49-31 45-8-3 18-27 20-45 8M60 52v53M42 104h36M50 52h20v18H50z"/></g></svg>
    <svg class="food-vector food-mug" viewBox="0 0 120 120" fill="none"><g stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M24 32h60v42a30 30 0 0 1-60 0V32Zm60 9h12a14 14 0 0 1 0 28H84M18 101h72"/></g></svg>
    <svg class="food-vector food-sparkle" viewBox="0 0 120 120" fill="none"><path d="M60 8 68 50l42 10-42 10-8 42-10-42-42-10 42-10 10-42Z" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/></svg>
    <svg class="food-vector tgh-vector tgh-cup" viewBox="0 0 120 120" fill="none"><path d="M25 30h63v42a31 31 0 0 1-63 0V30Zm63 10h10a14 14 0 0 1 0 28H88M18 103h78" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>
    <svg class="food-vector tgh-vector tgh-leaf" viewBox="0 0 120 120" fill="none"><path d="M99 18C57 17 26 34 24 67c-1 19 13 30 31 27 31-4 43-33 44-76Z" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/><path d="M20 101c18-25 36-42 67-65" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>
    <svg class="food-vector tgh-vector tgh-croissant" viewBox="0 0 120 120" fill="none"><path d="M18 72c8-28 27-43 42-43s34 15 42 43c-18 13-66 13-84 0Z" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/><path d="M35 68c4-13 10-22 18-28m-2 30c4-15 11-24 19-30m-2 30c4-12 10-19 16-25" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><path d="M28 85h64" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>
  `,
})
export class FoodBackdrop {
  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  private destroy = inject(DestroyRef);
  constructor() {
    afterNextRender(() => {
      gsap.registerPlugin(ScrollTrigger);
      const media = gsap.matchMedia();
      media.add('(prefers-reduced-motion: no-preference)', () => {
        const vectors = this.host.nativeElement.querySelectorAll<SVGElement>('.food-vector');
        vectors.forEach((vector, i) => gsap.fromTo(vector,
          { y: 0, rotation: i % 2 ? 12 : -12 },
          { y: i % 2 ? -150 : 170, rotation: i % 2 ? -24 : 24, ease: 'none',
            scrollTrigger: { start: 0, end: () => Math.max(1, ScrollTrigger.maxScroll(window)), scrub: 1.3, invalidateOnRefresh: true } },
        ));
      });
      let height = 0;
      let frame = 0;
      const resize = new ResizeObserver(() => {
        const next = document.body.scrollHeight;
        if (next === height) return;
        height = next;
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => ScrollTrigger.refresh());
      });
      resize.observe(document.body);
      this.destroy.onDestroy(() => { resize.disconnect(); cancelAnimationFrame(frame); media.revert(); });
    });
  }
}
