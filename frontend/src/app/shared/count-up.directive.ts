import { Directive, effect, ElementRef, inject, input, untracked } from '@angular/core';
import { MotionStore } from '../core/motion-store';

const DURATION_MS = 1000;
const easeOut = (progress: number) => 1 - Math.pow(1 - progress, 4);

/** Anima o número do valor anterior até o novo, escrevendo direto no elemento. */
@Directive({ selector: '[appCountUp]' })
export class CountUpDirective {
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly motion = inject(MotionStore);
  private current = 0;
  private frame = 0;

  readonly appCountUp = input.required<number>();
  readonly format = input<(value: number) => string>((value) =>
    Math.round(value).toLocaleString('pt-BR'),
  );

  constructor() {
    effect(() => this.animateTo(this.appCountUp(), this.format()));
  }

  private animateTo(target: number, format: (value: number) => string): void {
    cancelAnimationFrame(this.frame);

    if (untracked(this.motion.paused) || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.current = target;
      this.element.textContent = format(target);
      return;
    }

    const from = this.current;
    const started = performance.now();
    const step = (now: number) => {
      const progress = Math.min((now - started) / DURATION_MS, 1);
      this.current = from + (target - from) * easeOut(progress);
      this.element.textContent = format(this.current);
      if (progress < 1) this.frame = requestAnimationFrame(step);
    };
    this.frame = requestAnimationFrame(step);
  }
}
