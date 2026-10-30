import {
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { gsap } from 'gsap';
let selectId = 0;
export interface SelectOption {
  value: string;
  label: string;
}
@Component({
  selector: 'app-theme-select',
  template: ` <div class="theme-select field">
    <span [id]="id + '-label'">{{ label() }}</span>
    <button
      type="button"
      class="select-trigger"
      role="combobox"
      aria-haspopup="listbox"
      [attr.aria-labelledby]="id + '-label'"
      [attr.aria-expanded]="open()"
      [attr.aria-controls]="open() ? id : null"
      [attr.aria-activedescendant]="open() && filtered().length ? id + '-' + active() : null"
      (click)="toggle()"
      (keydown)="key($event)"
    >
      <span [class.select-placeholder]="!value()">{{ selectedLabel() }}</span
      ><svg
        [class.turned]="open()"
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="m6 9 6 6 6-6"
          stroke="currentColor"
          stroke-width="1.7"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
    </button>
    @if (open()) {
      <div class="select-menu">
        <input
          class="select-search"
          aria-label="Filter options"
          placeholder="Search…"
          [value]="search()"
          (input)="filter($event)"
          (keydown)="key($event)"
        />
        <div class="select-options" role="listbox" [id]="id" [attr.aria-labelledby]="id + '-label'">
          @for (option of filtered(); track option.value; let i = $index) {
            <button
              type="button"
              role="option"
              tabindex="-1"
              [id]="id + '-' + i"
              [attr.aria-selected]="option.value === value()"
              [class.highlighted]="active() === i"
              (mouseenter)="active.set(i)"
              (click)="choose(option.value)"
            >
              <span>{{ option.label }}</span>
              @if (option.value === value()) {
                <span class="select-check" aria-hidden="true">✓</span>
              }
            </button>
          } @empty {
            <p class="select-empty">No matching options</p>
          }
        </div>
      </div>
    }
  </div>`,
})
export class ThemeSelect {
  readonly label = input('Select an option');
  readonly value = input('');
  readonly options = input.required<readonly SelectOption[]>();
  readonly placeholder = input('Select an option');
  readonly valueChange = output<string>();
  readonly open = signal(false);
  readonly search = signal('');
  readonly active = signal(0);
  readonly id = `theme-select-${++selectId}`;
  readonly filtered = computed(() =>
    this.options().filter((o) => o.label.toLowerCase().includes(this.search().toLowerCase())),
  );
  readonly selectedLabel = computed(
    () => this.options().find((o) => o.value === this.value())?.label || this.placeholder(),
  );
  private host: ElementRef<HTMLElement> = inject(ElementRef);
  private destroy = inject(DestroyRef);
  private frame = 0;
  constructor() {
    const outside = (e: Event) => {
      if (e.target instanceof Node && !this.host.nativeElement.contains(e.target)) this.close();
    };
    this.host.nativeElement.ownerDocument.addEventListener('pointerdown', outside);
    this.destroy.onDestroy(() => {
      cancelAnimationFrame(this.frame);
      this.host.nativeElement.ownerDocument.removeEventListener('pointerdown', outside);
      gsap.killTweensOf(this.host.nativeElement.querySelector('.select-menu'));
    });
  }
  toggle() {
    if (this.open()) {
      this.close();
      return;
    }
    this.search.set('');
    this.active.set(
      Math.max(
        0,
        this.options().findIndex((o) => o.value === this.value()),
      ),
    );
    this.open.set(true);
    this.frame = requestAnimationFrame(() => {
      const menu = this.host.nativeElement.querySelector('.select-menu');
      if (menu && !matchMedia('(prefers-reduced-motion: reduce)').matches)
        gsap.from(menu, {
          opacity: 0,
          y: -5,
          duration: 0.18,
          ease: 'power2.out',
          clearProps: 'all',
        });
      this.scroll();
    });
  }
  close() {
    cancelAnimationFrame(this.frame);
    this.open.set(false);
  }
  choose(value: string) {
    this.valueChange.emit(value);
    this.close();
    this.host.nativeElement.querySelector<HTMLButtonElement>('.select-trigger')?.focus();
  }
  filter(event: Event) {
    this.search.set((event.target as HTMLInputElement).value);
    this.active.set(0);
  }
  key(event: KeyboardEvent) {
    if (event.key === 'Escape' && this.open()) {
      event.preventDefault();
      event.stopPropagation();
      this.close();
      this.host.nativeElement.querySelector<HTMLButtonElement>('.select-trigger')?.focus();
      return;
    }
    if (event.key === 'Tab') {
      if (!event.shiftKey && this.open() && event.target instanceof HTMLButtonElement) return;
      this.close();
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!this.open()) {
        this.toggle();
        return;
      }
      const length = this.filtered().length;
      if (length)
        this.active.set((this.active() + (event.key === 'ArrowDown' ? 1 : -1) + length) % length);
      this.scroll();
    } else if (
      (event.key === 'Enter' || event.key === ' ') &&
      this.open() &&
      !(event.key === ' ' && event.target instanceof HTMLInputElement)
    ) {
      event.preventDefault();
      const option = this.filtered()[this.active()];
      if (option) this.choose(option.value);
    }
  }
  private scroll() {
    this.host.nativeElement
      .querySelector(`#${this.id}-${this.active()}`)
      ?.scrollIntoView({ block: 'nearest' });
  }
}
