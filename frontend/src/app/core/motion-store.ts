import { DOCUMENT, effect, inject, Injectable, signal } from '@angular/core';
import { readStorage, writeStorage } from './storage';

export const MOTION_KEY = 'solscope.motion';

/** Pausa pedida na página: para as animações e a atualização automática (WCAG 2.2.2). */
@Injectable({ providedIn: 'root' })
export class MotionStore {
  private readonly document = inject(DOCUMENT);
  private readonly state = signal(readStorage(MOTION_KEY) === 'paused');

  readonly paused = this.state.asReadonly();

  constructor() {
    effect(() => this.apply(this.paused()));
  }

  toggle(): void {
    const next = !this.paused();
    this.state.set(next);
    writeStorage(MOTION_KEY, next ? 'paused' : 'running');
    this.apply(next);
  }

  private apply(paused: boolean): void {
    this.document.documentElement.dataset['motion'] = paused ? 'paused' : 'running';
  }
}
