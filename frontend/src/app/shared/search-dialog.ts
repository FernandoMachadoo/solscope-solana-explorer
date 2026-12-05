import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { ClusterStore } from '../core/cluster-store';
import { EXAMPLE_ACCOUNTS } from '../core/examples';
import { routeForQuery } from '../core/query';
import { RecentSearches } from '../core/recent-searches';
import { Identicon } from './identicon';
import { ShortenPipe } from './shorten.pipe';

@Component({
  selector: 'app-search-dialog',
  imports: [Identicon, ShortenPipe],
  host: {
    '(document:keydown.escape)': 'closed.emit()',
    '(keydown.tab)': 'trap($event, false)',
    '(keydown.shift.tab)': 'trap($event, true)',
  },
  template: `
    <!-- Atalho para o mouse; pelo teclado, Esc fecha -->
    <div class="backdrop" aria-hidden="true" (click)="closed.emit()"></div>
    <div class="dialog" role="dialog" aria-modal="true" aria-label="Buscar na rede">
      <form (submit)="$event.preventDefault(); submit()">
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          aria-hidden="true"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        <input
          #field
          class="mono"
          placeholder="Endereço ou assinatura de transação"
          aria-label="Endereço ou assinatura de transação"
          autocomplete="off"
          spellcheck="false"
          [value]="query()"
          [attr.aria-invalid]="error() || null"
          [attr.aria-describedby]="error() ? 'dialog-search-error' : null"
          (input)="edit(field.value)"
        />
        <button
          type="button"
          class="close kbd"
          aria-label="Esc, fechar a busca"
          (click)="closed.emit()"
        >
          Esc
        </button>
      </form>

      <!-- A região fica; o texto é recriado a cada envio para ser anunciado de novo -->
      <div role="alert">
        @for (attempt of [attempts()]; track attempt) {
          @if (error()) {
            <p class="error" id="dialog-search-error">
              Informe um endereço ou uma assinatura válidos.
            </p>
          }
        }
      </div>

      @if (recent.items().length) {
        <p class="group">Buscas recentes</p>
        @for (address of recent.items(); track address) {
          <button type="button" class="row" (click)="go(['/conta', address])">
            <app-identicon [value]="address" [size]="22" />
            <span class="mono">{{ address | shorten: 10 }}</span>
          </button>
        }
      }

      <p class="group">Exemplos</p>
      @for (example of examples(); track example.address) {
        <button type="button" class="row" (click)="go(['/conta', example.address])">
          <app-identicon [value]="example.address" [size]="22" />
          <span>{{ example.label }}</span>
        </button>
      }
    </div>
  `,
  styles: `
    :host {
      position: fixed;
      inset: 0;
      z-index: 50;
      display: flex;
      justify-content: center;
      padding: 13vh 16px 0;
    }

    .backdrop {
      position: absolute;
      inset: 0;
      background: var(--backdrop);
      backdrop-filter: blur(6px);
      animation: fade 160ms ease both;
    }

    .dialog {
      position: relative;
      width: min(600px, 100%);
      height: fit-content;
      max-height: 70vh;
      overflow-y: auto;
      padding-bottom: 8px;
      background: var(--surface);
      border: 1px solid var(--border-strong);
      border-radius: 16px;
      box-shadow: 0 32px 80px var(--shadow);
      animation: pop 240ms var(--ease) both;
    }

    form {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 0 16px;
      border-bottom: 1px solid var(--border);
      color: var(--text-muted);
    }

    .close {
      cursor: pointer;
    }

    form:focus-within {
      border-bottom-color: var(--accent);
      outline: 2px solid transparent;
      outline-offset: -2px;
    }

    input {
      flex: 1;
      min-width: 0;
      padding: 15px 0;
      background: none;
      border: 0;
      outline: none;
      color: var(--text);

      &::placeholder {
        color: var(--text-muted);
      }
    }

    .error {
      padding: 10px 16px 0;
      color: var(--negative);
      font-size: 13px;
    }

    .group {
      padding: 12px 16px 4px;
      color: var(--text-muted);
      font-size: 12px;
    }

    .row {
      display: flex;
      align-items: center;
      gap: 10px;
      width: calc(100% - 16px);
      margin: 0 8px;
      padding: 8px;
      background: none;
      border: 0;
      border-radius: 10px;
      text-align: left;
      cursor: pointer;

      &:hover {
        background: var(--surface-raised);
      }
    }

    @keyframes fade {
      from {
        opacity: 0;
      }
    }

    @keyframes pop {
      from {
        opacity: 0;
        transform: translateY(-10px) scale(0.97);
      }
    }
  `,
})
export class SearchDialog {
  private readonly router = inject(Router);
  private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');
  protected readonly recent = inject(RecentSearches);

  readonly closed = output();

  private readonly clusters = inject(ClusterStore);
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private navigated = false;

  protected readonly examples = computed(() => EXAMPLE_ACCOUNTS[this.clusters.current()]);
  protected readonly query = signal('');
  protected readonly error = signal(false);
  protected readonly attempts = signal(0);

  constructor() {
    const opener = document.activeElement;
    afterNextRender(() => this.field().nativeElement.focus());
    inject(DestroyRef).onDestroy(() => {
      // Fechado sem navegar, o foco volta a quem abriu, depois que o fundo deixa de ser inerte
      if (!this.navigated && opener instanceof HTMLElement) setTimeout(() => opener.focus());
    });
  }

  /** Tab no último controle volta ao primeiro, e Shift+Tab faz o inverso. */
  protected trap(event: Event, backwards: boolean): void {
    const controls = [...this.element.querySelectorAll<HTMLElement>('input, button')];
    const edge = backwards ? controls[0] : controls.at(-1);
    if (document.activeElement !== edge) return;
    event.preventDefault();
    (backwards ? controls.at(-1) : controls[0])?.focus();
  }

  protected edit(value: string): void {
    this.query.set(value);
    this.error.set(false);
  }

  protected submit(): void {
    const route = routeForQuery(this.query());
    this.error.set(!route);
    this.attempts.update((count) => count + 1);
    if (route) this.go(route);
    else this.field().nativeElement.focus();
  }

  protected go(route: string[]): void {
    // Para a própria tela não há troca de rota: o foco volta a quem abriu a busca
    this.navigated = this.router.url.split(/[?#]/)[0] !== route.join('/');
    this.closed.emit();
    void this.router.navigate(route);
  }
}
