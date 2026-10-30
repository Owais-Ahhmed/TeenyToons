import { Directive, ElementRef, OnDestroy, inject } from '@angular/core';
import { gsap } from 'gsap';

@Directive({
  selector: '[appProductImageMotion]',
  host: {
    '(mouseenter)': 'animate(true)',
    '(mouseleave)': 'animate(false)',
    '(focusin)': 'animate(true)',
    '(focusout)': 'leaveFocus($event)',
  },
})
export class ProductImageMotion implements OnDestroy {
  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  animate(enter: boolean) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const image = this.host.nativeElement.querySelector('img');
    if (!image) return;
    gsap.to(image, {
      scale: enter ? 1.035 : 1,
      y: enter ? -3 : 0,
      rotation: enter ? -0.5 : 0,
      duration: enter ? 0.45 : 0.35,
      ease: 'power2.out',
      overwrite: true,
    });
  }
  leaveFocus(event: FocusEvent) {
    if (!this.host.nativeElement.contains(event.relatedTarget as Node | null)) this.animate(false);
  }
  ngOnDestroy() {
    const image = this.host.nativeElement.querySelector('img');
    if (image) gsap.killTweensOf(image);
  }
}
