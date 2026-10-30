import {
  AfterViewInit,
  Component,
  ElementRef,
  inject,
  input,
  output,
  viewChild,
  OnDestroy,
} from '@angular/core';
import { gsap } from 'gsap';
import Lenis from 'lenis';
@Component({
  selector: 'app-modal',
  template: `<dialog
    #dialog
    [class.drawer]="drawer()"
    aria-labelledby="modal-title"
    (cancel)="cancel($event)"
    (click)="backdrop($event)"
  >
    <section class="modal-shell">
      <header>
        <h2 id="modal-title">{{ title() }}</h2>
        <button type="button" class="icon-button" aria-label="Close dialog" (click)="close()">
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            focusable="false"
          >
            <path
              d="m6 6 12 12M18 6 6 18"
              stroke="currentColor"
              stroke-width="1.8"
              stroke-linecap="round"
            />
          </svg>
        </button>
      </header>
      <ng-content />
    </section>
  </dialog>`,
})
export class Modal implements AfterViewInit, OnDestroy {
  title = input('');
  drawer = input(false);
  dismiss = output<void>();
  dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private host = inject(ElementRef);
  private context?: gsap.Context;
  private closing = false;
  private closingTween?: gsap.core.Tween;
  private scrollMedia?: gsap.MatchMedia;
  close() {
    if (this.closing) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.dismiss.emit();
      return;
    }
    this.closing = true;
    const shell = this.dialog().nativeElement.querySelector('.modal-shell');
    gsap.killTweensOf(shell);
    this.closingTween = gsap.to(shell, {
      opacity: 0,
      x: this.drawer() ? 20 : 0,
      y: this.drawer() ? 0 : 10,
      duration: 0.18,
      ease: 'power1.in',
      onComplete: () => this.dismiss.emit(),
    });
  }
  ngAfterViewInit() {
    this.dialog().nativeElement.showModal();
    if (!this.drawer()) {
      this.scrollMedia = gsap.matchMedia();
      this.scrollMedia.add('(prefers-reduced-motion: no-preference)', () => {
        const wrapper = this.dialog().nativeElement;
        const content = wrapper.querySelector<HTMLElement>('.modal-shell')!;
        const scroll = new Lenis({
          wrapper, content, eventsTarget: wrapper,
          autoRaf: false, smoothWheel: true, syncTouch: false, lerp: 0.12,
          prevent: node => !!node.closest('textarea, .leaflet-container, .select-options, .cart-suggestions-track'),
        });
        const tick = (time: number) => scroll.raf(time * 1000);
        gsap.ticker.add(tick);
        return () => { gsap.ticker.remove(tick); scroll.destroy(); };
      });
    }
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
      this.context = gsap.context(
        () =>
          gsap.from('.modal-shell', {
            x: this.drawer() ? 40 : 0,
            y: this.drawer() ? 0 : 24,
            opacity: 0,
            duration: 0.3,
            ease: 'power2.out',
            clearProps: 'all',
          }),
        this.host.nativeElement,
      );
  }
  cancel(e: Event) {
    e.preventDefault();
    this.close();
  }
  backdrop(e: MouseEvent) {
    if (e.target === this.dialog().nativeElement) this.close();
  }
  ngOnDestroy() {
    this.scrollMedia?.revert();
    this.closingTween?.kill();
    this.context?.revert();
    this.dialog().nativeElement.close();
  }
}
