import { Component, computed, inject } from '@angular/core';
import { ApiWake, WAKE_ESTIMATE_S } from '../core/api-wake';

@Component({
  selector: 'app-cold-start',
  template: `
    <!-- A região viva existe desde o início para o leitor de tela anunciar o aviso -->
    <div role="status">
      @if (seconds() !== null) {
        <div class="notice">
          <p>
            <strong>O servidor gratuito está acordando.</strong>
            Depois de um tempo sem visitas, a primeira resposta leva cerca de um minuto.
          </p>
        </div>
      }
      @if (overdue()) {
        <p class="muted overdue">Está demorando mais que o normal. A consulta continua.</p>
      }
    </div>
    @if (seconds() !== null) {
      <div class="progress">
        <progress
          max="100"
          [value]="percent()"
          aria-label="Progresso estimado da espera"
        ></progress>
        <span class="muted mono">{{ seconds() }} s</span>
      </div>
    }
  `,
  styles: `
    :host {
      display: block;
      width: min(1180px, 100%);
      margin: 0 auto;
      padding: 0 24px;
    }

    :host:has(.notice) {
      padding-top: 16px;
    }

    .progress {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-top: 8px;
      font-size: 13px;
    }

    progress {
      flex: 1;
      height: 6px;
      overflow: hidden;
      appearance: none;
      background: var(--surface-raised);
      border: 0;
      border-radius: 999px;

      &::-webkit-progress-bar {
        background: var(--surface-raised);
      }

      &::-webkit-progress-value {
        background: var(--accent);
      }

      &::-moz-progress-bar {
        background: var(--accent);
      }
    }

    .overdue {
      margin-top: 4px;
      font-size: 13px;
    }

    @media (max-width: 600px) {
      :host {
        padding-inline: 16px;
      }
    }
  `,
})
export class ColdStart {
  private readonly wake = inject(ApiWake);

  protected readonly seconds = this.wake.waitingSeconds;
  // A barra é uma estimativa, então nunca chega ao fim antes da resposta
  protected readonly percent = computed(() =>
    Math.min(95, ((this.seconds() ?? 0) / WAKE_ESTIMATE_S) * 100),
  );
  protected readonly overdue = computed(() => (this.seconds() ?? 0) > WAKE_ESTIMATE_S);
}
