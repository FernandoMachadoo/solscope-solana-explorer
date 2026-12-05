import {
  afterNextRender,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ClusterStore } from '../../core/cluster-store';
import { MotionStore } from '../../core/motion-store';
import { NetworkStore } from '../../core/network-store';
import { EXAMPLE_ACCOUNTS } from '../../core/examples';
import { routeForQuery } from '../../core/query';
import { RecentSearches } from '../../core/recent-searches';
import { CountUpDirective } from '../../shared/count-up.directive';
import { DemoTransaction } from '../../shared/demo-transaction';
import { focusElement } from '../../shared/focus';
import { Globe } from '../../shared/globe';
import { Identicon } from '../../shared/identicon';
import { ShortenPipe } from '../../shared/shorten.pipe';
import { TpsChart } from '../../shared/tps-chart';

const RING_RADIUS = 54;

function formatDuration(totalSeconds: number): string {
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h`;
  return hours > 0 ? `${hours}h ${minutes}min` : `${minutes}min`;
}

@Component({
  imports: [
    CountUpDirective,
    DemoTransaction,
    FormsModule,
    Globe,
    Identicon,
    RouterLink,
    ShortenPipe,
    TpsChart,
  ],
  selector: 'app-home',
  styleUrl: './home.scss',
  templateUrl: './home.html',
})
export class Home {
  private readonly router = inject(Router);
  protected readonly recent = inject(RecentSearches);
  protected readonly network = inject(NetworkStore);
  protected readonly clusters = inject(ClusterStore);
  protected readonly motion = inject(MotionStore);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  protected readonly query = signal('');
  protected readonly error = signal<string | null>(null);
  protected readonly attempts = signal(0);
  /** Nova tentativa pedida pelo usuário: as automáticas não mudam o texto do botão. */
  protected readonly retrying = signal(false);
  private retried = false;
  protected readonly examples = computed(() => EXAMPLE_ACCOUNTS[this.clusters.current()]);

  protected readonly ringLength = 2 * Math.PI * RING_RADIUS;
  protected readonly ringRadius = RING_RADIUS;
  protected readonly ringOffset = computed(() => {
    const progress = this.network.stats()?.epochProgressPct ?? 0;
    return this.ringLength * (1 - progress / 100);
  });

  protected readonly clusterLabel = computed(() =>
    this.clusters.current() === 'devnet' ? 'Devnet' : 'Mainnet',
  );
  protected readonly epochLeft = computed(() =>
    formatDuration(this.network.stats()?.epochSecondsLeft ?? 0),
  );

  protected readonly formatPercent = (value: number) =>
    `${value.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;
  protected readonly formatMs = (value: number) => `${Math.round(value)} ms`;

  protected readonly features = [
    {
      title: 'Carteira em um clique',
      text: 'Conecte a Phantom e veja a própria conta. O SolScope é somente leitura e nunca pede assinatura.',
    },
    {
      title: 'Transações legíveis',
      text: 'Quem pagou, quem recebeu, quais programas rodaram e a taxa, sem precisar decifrar JSON.',
    },
    {
      title: 'Feito para falhar bem',
      text: 'Cache, novas tentativas e histórico parcial mantêm a tela útil quando a RPC pública limita o acesso.',
    },
  ];

  constructor() {
    effect(() => {
      if (!this.network.loading()) untracked(() => this.retrying.set(false));
    });
    effect(() => {
      if (this.network.unavailable() || this.network.stale() || !this.retried) return;
      this.retried = false;
      // O aviso sai da tela junto com o botão que estava focado
      afterNextRender(
        () => {
          if (document.activeElement === document.body) {
            focusElement(this.host.querySelector('h1'));
          }
        },
        { injector: this.injector },
      );
    });
  }

  protected retry(): void {
    if (this.retrying()) return;
    this.retried = true;
    this.retrying.set(true);
    this.network.retry();
  }

  protected edit(value: string): void {
    this.query.set(value);
    this.error.set(null);
  }

  protected search(field: HTMLInputElement): void {
    const route = routeForQuery(this.query());
    this.attempts.update((count) => count + 1);
    if (!route) {
      this.error.set('Informe um endereço ou uma assinatura de transação válidos.');
      field.focus();
      return;
    }
    this.error.set(null);
    this.router.navigate(route);
  }
}
