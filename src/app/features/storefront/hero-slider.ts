import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { gsap } from 'gsap';
import { Product } from '../../core/models/storefront.models';
import { productImage } from '../../core/models/product-image';

@Component({
  selector: 'app-hero-slider',
  template: ` <section
    #hero
    class="hero hero-carousel"
    aria-roledescription="carousel"
    aria-label="Kitchen highlights"
    (mouseenter)="hovered.set(true)"
    (mouseleave)="hovered.set(false)"
    (focusin)="focused.set(true)"
    (focusout)="leaveFocus($event)"
    (keydown)="navigate($event)"
  >
    @for (slide of slides(); track $index; let i = $index) {
      <div
        class="hero-slide"
        [class.is-active]="active() === i"
        [attr.aria-hidden]="active() !== i"
        [attr.inert]="active() !== i ? '' : null"
        role="group"
        aria-roledescription="slide"
        [attr.aria-label]="i + 1 + ' of ' + slides().length"
      >
        @if (slide.image) {
          <img class="hero-product-image" [src]="slide.image" [alt]="slide.productName" loading="eager" [attr.fetchpriority]="i === 0 ? 'high' : 'auto'" decoding="async" (load)="showImage($event)" (error)="imageFailed($event, slide.originalImage)" />
        }
        <div class="hero-shade"></div>
        <div class="hero-copy">
          <p class="eyebrow">{{ slide.eyebrow }}</p>
          <h1>{{ slide.first }}<br />{{ slide.second }}</h1>
          <p>{{ slide.description }}</p>
          <button class="primary light" (click)="explore.emit()">
            {{ slide.action }} <span>↗</span>
          </button>
        </div>
      </div>
    }
    <div class="hero-stamp">{{ retail() ? 'MADE TO DELIGHT' : 'MADE FRESH' }}<br /><b>{{ retail() ? 'Always.' : 'Always.' }}</b></div>
    <div class="hero-controls">
      <div class="hero-dots" aria-label="Choose a slide">
        @for (slide of slides(); track $index; let i = $index) {
          <button
            [class.active]="active() === i"
            [attr.aria-label]="'Show slide ' + (i + 1)"
            [attr.aria-pressed]="active() === i"
            (click)="go(i)"
          >
            <span></span>
          </button>
        }
      </div>
      <div class="hero-arrows">
        <button (click)="go(active() - 1)" aria-label="Previous slide">←</button
        ><button
          (click)="playing.set(!playing())"
          [attr.aria-label]="playing() ? 'Pause slideshow' : 'Play slideshow'"
        >
          {{ playing() ? 'Ⅱ' : '▶' }}</button
        ><button (click)="go(active() + 1)" aria-label="Next slide">→</button>
      </div>
    </div>
    <span class="sr-only" aria-live="polite">{{
      playing() ? '' : 'Slide ' + (active() + 1) + ' of ' + slides().length
    }}</span>
  </section>`,
})
export class HeroSlider {
  readonly products = input<Product[]>([]);
  readonly retail = input(false);
  readonly paused = input(false);
  readonly explore = output<void>();
  readonly active = signal(0);
  readonly playing = signal(true);
  readonly hovered = signal(false);
  readonly focused = signal(false);
  private readonly foodSlideCopy = [
    {
      eyebrow: 'FRESH FROM OUR KITCHEN',
      first: 'Your cravings.',
      second: 'Our happy place.',
      description: 'Big flavours. Fresh ingredients. Your favourites, a few taps away.',
      action: 'Explore the menu',
    },
    {
      eyebrow: 'A LITTLE COMFORT, FRESHLY MADE',
      first: 'Good food.',
      second: 'Better moments.',
      description: 'Slow down, settle in, and find a new favourite from our kitchen.',
      action: 'Find your favourite',
    },
    {
      eyebrow: 'SOMETHING WORTH SHARING',
      first: 'Gather around.',
      second: 'Dig right in.',
      description: 'For family nights, friendly catch-ups, and everything in between.',
      action: 'Discover the menu',
    },
  ];
  private readonly retailSlideCopy = [
    { eyebrow: 'NEW ARRIVALS', first: 'Little joys.', second: 'Big smiles.', description: 'Discover playful finds, thoughtful gifts, and everyday essentials for every little moment.', action: 'Shop the collection' },
    { eyebrow: 'MADE TO DELIGHT', first: 'Find a gift.', second: 'Make it special.', description: 'From character favourites to creative essentials, there is something lovely for everyone.', action: 'Find a favourite' },
    { eyebrow: 'FOR EVERY ADVENTURE', first: 'Playful picks.', second: 'Ready to share.', description: 'Brighten birthdays, school days, and family moments with gifts made to be enjoyed.', action: 'Explore products' },
  ];
  readonly slides = computed(() => {
    const seen = new Set<string>();
    const products = this.products().filter(p => {
      if (!p.imageUrl || p.isAvailable === false || seen.has(p.imageUrl)) return false;
      seen.add(p.imageUrl);
      return true;
    });
    const copySet = this.retail() ? this.retailSlideCopy : this.foodSlideCopy;
    return copySet.map((copy, i) => {
      const product = products.length ? products[i % products.length] : undefined;
      const source = product?.imageUrls?.[0] || product?.imageUrl || '';
      return { ...copy, image: source ? productImage(source, 2560) : '', originalImage: source, productName: product?.name ?? '' };
    });
  });
  showImage(event: Event) {
    (event.target as HTMLImageElement).style.visibility = 'visible';
  }
  imageFailed(event: Event, original: string) {
    const image = event.target as HTMLImageElement;
    if (original && image.src !== new URL(original, document.baseURI).href) image.src = original;
    else image.style.visibility = 'hidden';
  }
  private hero = viewChild.required<ElementRef<HTMLElement>>('hero');
  private destroy = inject(DestroyRef);
  private transitioning = false;
  private timer?: ReturnType<typeof setInterval>;
  private frame = 0;
  private reduced?: MediaQueryList;
  constructor() {
    afterNextRender(() => {
      this.reduced = matchMedia('(prefers-reduced-motion: reduce)');
      if (this.reduced.matches) this.playing.set(false);
      const preference = () => {
        if (this.reduced?.matches) {
          this.playing.set(false);
          this.reset();
        }
      };
      this.reduced.addEventListener('change', preference);
      this.timer = setInterval(() => {
        if (
          this.playing() &&
          !this.paused() &&
          !this.hovered() &&
          !this.focused() &&
          !document.hidden &&
          !this.reduced?.matches
        )
          this.go(this.active() + 1);
      }, 6500);
      this.destroy.onDestroy(() => {
        clearInterval(this.timer);
        cancelAnimationFrame(this.frame);
        this.reduced?.removeEventListener('change', preference);
        this.reset();
      });
    });
  }
  go(index: number) {
    const next = (index + this.slides().length) % this.slides().length;
    if (next === this.active() || this.transitioning) return;
    const slides = this.hero().nativeElement.querySelectorAll<HTMLElement>('.hero-slide');
    if (this.reduced?.matches) {
      this.active.set(next);
      return;
    }
    this.transitioning = true;
    const old = slides[this.active()];
    const incoming = slides[next];
    gsap.fromTo(
      old,
      { autoAlpha: 1 },
      {
        autoAlpha: 0,
        duration: 0.6,
        ease: 'power2.inOut',
        onComplete: () => gsap.set(old, { clearProps: 'opacity,visibility' }),
      },
    );
    gsap.set(incoming, { autoAlpha: 0 });
    this.active.set(next);
    this.frame = requestAnimationFrame(() => {
      gsap.fromTo(
        incoming,
        { autoAlpha: 0 },
        {
          autoAlpha: 1,
          duration: 0.7,
          ease: 'power2.inOut',
          clearProps: 'opacity,visibility',
          onComplete: () => {
            this.transitioning = false;
          },
        },
      );
      gsap.fromTo(
        incoming.querySelector('.hero-copy'),
        { y: 14, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.65, delay: 0.1, ease: 'power2.out', clearProps: 'all' },
      );
    });
  }
  private reset() {
    const slides = this.hero().nativeElement.querySelectorAll('.hero-slide, .hero-copy');
    gsap.killTweensOf(slides);
    gsap.set(slides, { clearProps: 'opacity,visibility,transform' });
    this.transitioning = false;
  }
  leaveFocus(event: FocusEvent) {
    if (!this.hero().nativeElement.contains(event.relatedTarget as Node | null))
      this.focused.set(false);
  }
  navigate(event: KeyboardEvent) {
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      this.go(this.active() + (event.key === 'ArrowRight' ? 1 : -1));
    }
  }
}
