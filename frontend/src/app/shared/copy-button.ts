import { Component, computed, DestroyRef, inject, input, signal } from '@angular/core';

@Component({
  selector: 'app-copy-button',
  template: `
    <button
      type="button"
      class="copy"
      [class.done]="state() === 'copied'"
      [class.error]="state() === 'failed'"
      (click)="copy()"
    >
      @if (state() === 'copied') {
        <svg
          width="13"
          height="13"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="3"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="m5 13 4 4L19 7" />
        </svg>
        Copiado
      } @else if (state() === 'failed') {
        Falha ao copiar
      } @else {
        <svg
          width="13"
          height="13"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <rect x="9" y="9" width="12" height="12" rx="2" />
          <path d="M5 15V5a2 2 0 0 1 2-2h10" />
        </svg>
        Copiar<span class="sr-only">&ngsp;{{ what() }}</span>
      }
    </button>
    <span class="sr-only" role="status">{{ result() }}</span>
  `,
  styles: `
    .copy {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 3px 9px;
      background: var(--surface-raised);
      border: 1px solid var(--border);
      border-radius: 7px;
      color: var(--text-muted);
      font-family: var(--font-sans);
      font-size: 12px;
      cursor: pointer;
      transition:
        color 140ms ease,
        border-color 140ms ease;

      &:hover {
        border-color: var(--border-strong);
        color: var(--text);
      }

      &.done {
        border-color: color-mix(in srgb, var(--accent) 40%, transparent);
        color: var(--accent);
      }

      &.error {
        color: var(--negative);
      }
    }
  `,
})
export class CopyButton {
  readonly value = input.required<string>();
  /** O que é copiado, para o nome do botão. */
  readonly what = input('valor');
  protected readonly state = signal<'idle' | 'copied' | 'failed'>('idle');
  protected readonly result = computed(() => {
    if (this.state() === 'idle') return '';
    return this.state() === 'copied' ? 'Copiado para a área de transferência' : 'Falha ao copiar';
  });
  private resetTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.resetTimer));
  }

  protected async copy(): Promise<void> {
    try {
      // Falha sem permissão ou fora de contexto seguro, onde `clipboard` nem existe
      await navigator.clipboard.writeText(this.value());
      this.state.set('copied');
    } catch {
      this.state.set('failed');
    }
    clearTimeout(this.resetTimer);
    this.resetTimer = setTimeout(() => this.state.set('idle'), 1500);
  }
}
