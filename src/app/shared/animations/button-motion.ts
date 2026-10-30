import { afterNextRender, DestroyRef, Directive, ElementRef, inject } from '@angular/core';
import { gsap } from 'gsap';

/** Delegated feedback includes buttons created later inside dialogs and forms. */
@Directive({ selector: '[appButtonMotion]' })
export class ButtonMotion {
  private host = inject(ElementRef<HTMLElement>);
  private destroy = inject(DestroyRef);
  constructor() {
    afterNextRender(() => {
      const root = this.host.nativeElement;
      const motion = matchMedia('(prefers-reduced-motion: reduce)');
      const animated = new Set<HTMLButtonElement>();
      const click = (event: Event) => {
        if (motion.matches) return;
        const button = event.target instanceof Element ? event.target.closest('button') : null;
        // Leaflet owns its own transforms and controls.
        if (!button || button.disabled || button.closest('.leaflet-container')) return;
        animated.add(button);
        gsap.killTweensOf(button);
        gsap.fromTo(
          button,
          { scale: 0.97 },
          {
            scale: 1,
            duration: 0.28,
            ease: 'power2.out',
            clearProps: 'scale',
            onComplete: () => {
              animated.delete(button);
            },
          },
        );
      };
      const reset = () => {
        if (motion.matches) {
          for (const button of animated) {
            gsap.killTweensOf(button);
            gsap.set(button, { clearProps: 'scale' });
          }
          animated.clear();
        }
      };
      root.addEventListener('click', click, true);
      motion.addEventListener('change', reset);
      this.destroy.onDestroy(() => {
        root.removeEventListener('click', click, true);
        motion.removeEventListener('change', reset);
        for (const button of animated) {
          gsap.killTweensOf(button);
          gsap.set(button, { clearProps: 'scale' });
        }
      });
    });
  }
}
