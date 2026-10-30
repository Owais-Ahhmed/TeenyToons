import { afterNextRender, Component, DestroyRef, ElementRef, inject } from '@angular/core';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

@Component({
  selector: 'app-food-backdrop',
  host: { 'aria-hidden': 'true', 'class': 'food-backdrop' },
  template: `
    <svg class="food-vector food-coffee" viewBox="0 0 120 120" fill="none"><g stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M25 48h57v25a25 25 0 0 1-50 0V48Zm57 3h8a12 12 0 0 1 0 24H82M20 102h75M45 34c-10-11 10-12 0-24m18 24c-10-11 10-12 0-24"/></g></svg>
    <svg class="food-vector food-pizza" viewBox="0 0 120 120" fill="none"><g stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m20 27 80 12-61 66L20 27Z"/><path d="M19 27c26-8 56-4 82 12l-7 9c-24-15-45-18-72-11"/><circle cx="46" cy="53" r="7"/><circle cx="66" cy="61" r="6"/><circle cx="42" cy="79" r="5"/></g></svg>
    <svg class="food-vector food-leaf" viewBox="0 0 120 120" fill="none"><g stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M28 96C3 61 35 19 98 18c7 60-32 96-70 78Zm-8 13 62-72M35 91l-2-27m17 10 27-1M59 61l-2-24"/></g></svg>
    <svg class="food-vector food-burger" viewBox="0 0 120 120" fill="none"><g stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M17 49a43 35 0 0 1 86 0H17Zm-3 12 17 7 19-7 19 7 18-7 17 7M18 80h84M20 92h80l-5 10H25l-5-10Z"/><path d="m39 30 2 3m17-10 2 3m17 5 2 3"/></g></svg>
    <svg class="food-vector food-cutlery" viewBox="0 0 120 120" fill="none"><g stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M28 15v25c0 13 24 13 24 0V15M40 15v90M89 15C70 28 70 55 89 58V15Zm0 43v47"/></g></svg>
    <svg class="food-vector food-bowl" viewBox="0 0 120 120" fill="none"><g stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M14 57h92a46 35 0 0 1-92 0Zm25 36v10h42V93M33 43c-10-10 10-13 0-25m24 25c-10-10 10-13 0-25m24 25c-10-10 10-13 0-25"/></g></svg>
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
