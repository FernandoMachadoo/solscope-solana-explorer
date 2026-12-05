import { DOCUMENT, effect, inject, Injectable, signal, computed, DestroyRef } from '@angular/core';
import { readStorage, writeStorage } from './storage';

export type Theme = 'light' | 'dark';

// A mesma chave é lida pelo script de `index.html`, que pinta o tema antes do Angular subir
export const THEME_KEY = 'solscope.theme';
const THEME_COLORS: Record<Theme, string> = { dark: '#06070b', light: '#f6f8fb' };

/** Sem escolha salva, o tema acompanha o sistema. */
@Injectable({ providedIn: 'root' })
export class ThemeStore {
  private readonly document = inject(DOCUMENT);
  private readonly media = this.document.defaultView?.matchMedia?.('(prefers-color-scheme: light)');
  private readonly system = signal<Theme>(this.media?.matches ? 'light' : 'dark');
  private readonly chosen = signal<Theme | null>(stored());

  readonly current = computed(() => this.chosen() ?? this.system());

  constructor() {
    const follow = (event: MediaQueryListEvent) =>
      this.system.set(event.matches ? 'light' : 'dark');
    this.media?.addEventListener?.('change', follow);
    inject(DestroyRef).onDestroy(() => this.media?.removeEventListener?.('change', follow));

    effect(() => this.apply(this.current()));
  }

  toggle(): void {
    const next: Theme = this.current() === 'dark' ? 'light' : 'dark';
    this.chosen.set(next);
    writeStorage(THEME_KEY, next);
    // Aplicado na hora: quem lê as variáveis CSS logo em seguida já vê o tema novo
    this.apply(next);
  }

  private apply(theme: Theme): void {
    this.document.documentElement.dataset['theme'] = theme;
    this.document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', THEME_COLORS[theme]);
  }
}

function stored(): Theme | null {
  const value = readStorage(THEME_KEY);
  return value === 'light' || value === 'dark' ? value : null;
}
