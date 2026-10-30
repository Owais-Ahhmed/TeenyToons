import { Injectable, OnDestroy } from '@angular/core';
import { gsap } from 'gsap';

@Injectable({ providedIn: 'root' })
export class CartFlight implements OnDestroy {
  private flights = new Map<HTMLElement, gsap.core.Timeline>();
  fly(
    source: DOMRect,
    image: string | undefined,
    label: string,
    target: HTMLElement,
  ): Promise<void> {
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    if (motion.matches) return Promise.resolve();
    const end = target.getBoundingClientRect();
    const size = 64;
    const ball = document.createElement('div');
    ball.className = 'cart-flight';
    ball.setAttribute('aria-hidden', 'true');
    if (image) {
      const img = document.createElement('img');
      img.src = image;
      img.alt = '';
      img.onerror = () => {
        ball.textContent = label.slice(0, 1);
      };
      ball.append(img);
    } else {
      ball.textContent = label.slice(0, 1);
    }
    Object.assign(ball.style, {
      left: `${source.left + source.width / 2 - size / 2}px`,
      top: `${source.top + source.height / 2 - size / 2}px`,
    });
    document.body.append(ball);
    const dx = end.left + end.width / 2 - (source.left + source.width / 2);
    const dy = end.top + end.height / 2 - (source.top + source.height / 2);
    const apex = Math.max(16 - (source.top + source.height / 2 - size / 2), Math.min(dy, 0) - 110);
    return new Promise((resolve) => {
      const cancel = () => {
        if (motion.matches) timeline.kill();
      };
      const done = () => {
        motion.removeEventListener('change', cancel);
        gsap.set(target, { clearProps: 'transform' });
        ball.remove();
        this.flights.delete(ball);
        resolve();
      };
      // Independent axes form a restrained basketball-like arc, then a small landing bounce.
      const timeline = gsap.timeline({ onComplete: done, onInterrupt: done });
      motion.addEventListener('change', cancel);
      this.flights.set(ball, timeline);
      timeline
        .to(ball, { x: dx, duration: 0.85, ease: 'power1.inOut' }, 0)
        .to(ball, { y: apex, duration: 0.4, ease: 'power2.out' }, 0)
        .to(ball, { y: dy, duration: 0.45, ease: 'power2.in' }, 0.4)
        .to(ball, { scale: 0.24, rotation: 100, duration: 0.85, ease: 'power1.inOut' }, 0)
        .to(ball, { opacity: 0, duration: 0.12 }, 0.76)
        .to(
          target,
          {
            keyframes: [
              { scale: 1.08, y: 2, duration: 0.1 },
              { scale: 1, y: 0, duration: 0.24 },
            ],
            ease: 'power2.out',
            clearProps: 'transform',
          },
          0.78,
        );
    });
  }
  ngOnDestroy() {
    for (const timeline of [...this.flights.values()]) timeline.kill();
  }
}
