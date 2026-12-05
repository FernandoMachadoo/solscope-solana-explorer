import { DatePipe, DecimalPipe } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import {
  catchError,
  defer,
  EMPTY,
  exhaustMap,
  merge,
  startWith,
  Subject,
  switchMap,
  tap,
} from 'rxjs';
import { ClusterStore } from '../../core/cluster-store';
import { AccountOverview, Cluster, HistoryPage, TxSummary } from '../../core/models';
import { isAddress } from '../../core/query';
import { RecentSearches } from '../../core/recent-searches';
import { apiErrorMessage, SolanaApi } from '../../core/solana-api';
import { CopyButton } from '../../shared/copy-button';
import { CountUpDirective } from '../../shared/count-up.directive';
import { rescueFocus } from '../../shared/focus';
import { Identicon } from '../../shared/identicon';
import { ProgramNamePipe } from '../../shared/program-name.pipe';
import { ShortenPipe } from '../../shared/shorten.pipe';
import { SolPipe } from '../../shared/sol.pipe';

type TxFilter = 'all' | 'in' | 'out' | 'failed';

const PROGRAM_LIMIT = 5;
/** Linhas que cabem na lista de tokens antes de ela rolar. */
const TOKENS_IN_VIEW = 9;

const FILTERS: { value: TxFilter; label: string }[] = [
  { value: 'all', label: 'Todas' },
  { value: 'in', label: 'Entradas' },
  { value: 'out', label: 'Saídas' },
  { value: 'failed', label: 'Falhas' },
];

@Component({
  imports: [
    CopyButton,
    CountUpDirective,
    DatePipe,
    DecimalPipe,
    Identicon,
    ProgramNamePipe,
    RouterLink,
    ShortenPipe,
    SolPipe,
  ],
  selector: 'app-account',
  styleUrl: './account.scss',
  templateUrl: './account.html',
})
export class Account {
  private readonly api = inject(SolanaApi);
  private readonly recent = inject(RecentSearches);
  protected readonly clusters = inject(ClusterStore);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly programName = new ProgramNamePipe();

  readonly address = input.required<string>();
  protected readonly invalid = computed(() => !isAddress(this.address()));

  protected readonly filters = FILTERS;
  protected readonly tokensInView = TOKENS_IN_VIEW;
  /** Barra do fluxo que está na ordem do Tab; as setas percorrem as outras. */
  protected readonly activeBar = signal(0);
  private readonly rendered = signal(false);
  protected readonly filter = signal<TxFilter>('all');

  protected readonly overview = signal<AccountOverview | null>(null);
  protected readonly overviewError = signal<string | null>(null);
  protected readonly loadingOverview = signal(true);
  protected readonly refreshingOverview = signal(false);

  protected readonly transactions = signal<TxSummary[]>([]);
  protected readonly nextBefore = signal<string | null>(null);
  protected readonly historyError = signal<string | null>(null);
  protected readonly loadingHistory = signal(true);
  /** A primeira página chegou: só então os totais dizem algo. */
  protected readonly historyLoaded = signal(false);
  protected readonly loadingMore = signal(false);

  protected readonly hasPartialRows = computed(() => this.transactions().some((tx) => tx.partial));

  protected readonly tokenSummary = computed(() => {
    const account = this.overview();
    if (!account) return null;
    if (account.tokensUnavailable) {
      return account.tokens.length ? `${account.tokens.length}+` : '—';
    }
    return (account.tokenCount ?? account.tokens.length).toLocaleString('pt-BR');
  });

  protected readonly visible = computed(() => {
    const filter = this.filter();
    const all = this.transactions();
    if (filter === 'all') return all;
    return all.filter((tx) => (filter === 'failed' ? !tx.success : tx.direction === filter));
  });

  protected readonly totals = computed(() => {
    const items = this.transactions();
    return {
      received: items.filter((tx) => tx.changeSol > 0).reduce((sum, tx) => sum + tx.changeSol, 0),
      sent: items.filter((tx) => tx.changeSol < 0).reduce((sum, tx) => sum - tx.changeSol, 0),
      fees: items.reduce((sum, tx) => sum + tx.feeSol, 0),
      failed: items.filter((tx) => !tx.success).length,
      count: items.length,
      detailed: items.filter((tx) => !tx.partial).length,
    };
  });

  /** Sem histórico, ou só com linhas sem detalhe, um zero pareceria dado real. */
  protected readonly totalsUnknown = computed(() => {
    const { count, detailed } = this.totals();
    return !this.historyLoaded() || (count > 0 && detailed === 0);
  });

  protected readonly receivedNote = computed(() => {
    if (!this.historyLoaded()) {
      return this.historyError() ? 'Histórico indisponível' : 'Carregando o histórico';
    }
    const { count, detailed } = this.totals();
    return detailed < count
      ? `Parcial: ${detailed} de ${count} transações`
      : 'Nas transações carregadas';
  });

  /** Texto da região viva da tela, que começa vazia para as mudanças serem anunciadas. */
  protected readonly announcement = computed(() => {
    if (!this.rendered() || this.invalid()) return '';
    if (this.loadingOverview()) return 'Carregando a conta…';
    if (this.loadingHistory()) return 'Carregando transações…';
    if (this.loadingMore()) return 'Carregando mais transações…';
    const account = this.overview() ? 'Conta carregada. ' : '';
    if (!this.historyLoaded()) return account.trim();

    const shown = this.visible();
    if (!shown.length) {
      const empty = this.transactions().length
        ? 'Nenhuma transação com esse filtro.'
        : 'Nenhuma transação exibida.';
      return account + empty;
    }
    const failed = shown.filter((tx) => !tx.success).length;
    const list = shown.length === 1 ? '1 transação exibida' : `${shown.length} transações exibidas`;
    return `${account}${list}, ${failed} com falha.`;
  });

  protected readonly programs = computed(() => {
    const counts = new Map<string, number>();
    for (const tx of this.transactions()) {
      for (const program of tx.programs) counts.set(program, (counts.get(program) ?? 0) + 1);
    }
    const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, PROGRAM_LIMIT);
    const top = ranked[0]?.[1] ?? 1;
    return ranked.map(([full, count]) => ({
      full,
      name: this.programName.transform(full),
      count,
      width: (count / top) * 100,
    }));
  });

  /** Barras em ordem cronológica, com entradas para cima e saídas para baixo a partir do zero. */
  protected readonly flow = computed(() => {
    const moves = this.transactions()
      .filter((tx) => tx.direction !== 'none')
      .slice()
      .reverse();
    const peak = Math.max(...moves.map((tx) => Math.abs(tx.changeSol)), 0);
    if (peak === 0) return [];
    return moves.map((tx) => ({
      signature: tx.signature,
      direction: tx.direction,
      changeSol: tx.changeSol,
      height: Math.max((Math.abs(tx.changeSol) / peak) * 100, 3),
    }));
  });

  protected readonly formatSol = (value: number) =>
    `${value.toLocaleString('pt-BR', { maximumFractionDigits: value < 1 ? 9 : 4 })} SOL`;

  private readonly overviewRequest$ = new Subject<void>();
  private readonly historyRequest$ = new Subject<void>();
  private readonly target = computed(() => ({
    address: this.address(),
    cluster: this.clusters.current(),
  }));

  constructor() {
    afterNextRender(() => this.rendered.set(true));

    toObservable(this.target)
      .pipe(
        tap(() => this.reset()),
        // switchMap cancela tudo da conta ou rede anterior, inclusive o "carregar mais"
        switchMap(({ address, cluster }) => {
          if (!isAddress(address)) return EMPTY;
          // Fluxos independentes: repetir ou falhar em um não mexe no outro
          return merge(
            this.overviewRequest$.pipe(
              startWith(undefined),
              exhaustMap(() => this.loadOverview(address, cluster)),
            ),
            this.historyRequest$.pipe(
              startWith(undefined),
              exhaustMap(() => this.loadHistory(address, cluster)),
            ),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe();
  }

  protected reloadOverview(): void {
    rescueFocus(this.injector, () => this.find('h1'));
    this.overviewRequest$.next();
  }

  /** Busca a página que falta: a primeira, se ela falhou, ou a seguinte. */
  protected loadHistoryPage(): void {
    rescueFocus(this.injector, () => this.find('.history-title'));
    this.historyRequest$.next();
  }

  protected moveBar(event: KeyboardEvent): void {
    const last = this.flow().length - 1;
    const current = Math.min(this.activeBar(), last);
    const targets: Record<string, number> = {
      ArrowLeft: current - 1,
      ArrowRight: current + 1,
      Home: 0,
      End: last,
    };
    if (!(event.key in targets)) return;
    event.preventDefault();
    const next = Math.max(0, Math.min(last, targets[event.key]));
    this.activeBar.set(next);
    this.host.querySelectorAll<HTMLElement>('.flow__bar')[next]?.focus();
  }

  private find(selector: string): HTMLElement | null {
    return this.host.querySelector<HTMLElement>(selector);
  }

  protected relative(blockTime: number | null): string {
    if (!blockTime) return '—';
    const minutes = Math.round((blockTime * 1000 - Date.now()) / 60000);
    const format = new Intl.RelativeTimeFormat('pt-BR', { numeric: 'auto' });
    if (Math.abs(minutes) < 1) return 'agora há pouco';
    if (Math.abs(minutes) < 60) return format.format(minutes, 'minute');
    const hours = Math.round(minutes / 60);
    if (Math.abs(hours) < 24) return format.format(hours, 'hour');
    return format.format(Math.round(hours / 24), 'day');
  }

  // O estado de carregamento muda só com resposta ou erro: o cancelamento de uma
  // busca não pode marcar como concluída a que a substituiu
  private loadOverview(address: string, cluster: Cluster) {
    return defer(() => {
      this.overviewError.set(null);
      this.loadingOverview.set(this.overview() === null);
      this.refreshingOverview.set(true);
      return this.api.account(address, cluster).pipe(
        tap((overview) => {
          // A nova tentativa dos tokens some quando a lista vem completa
          rescueFocus(this.injector, () => this.find('.tokens-title') ?? this.find('h1'));
          this.overview.set(overview);
          this.recent.add(overview.address);
          this.overviewDone();
        }),
        catchError((error: unknown) => {
          this.overviewError.set(apiErrorMessage(error));
          this.overviewDone();
          return EMPTY;
        }),
      );
    });
  }

  private overviewDone(): void {
    this.loadingOverview.set(false);
    this.refreshingOverview.set(false);
  }

  private loadHistory(address: string, cluster: Cluster) {
    return defer(() => {
      const before = this.nextBefore() ?? undefined;
      if (this.historyLoaded() && !before) return EMPTY;

      const busy = before ? this.loadingMore : this.loadingHistory;
      busy.set(true);
      this.historyError.set(null);
      return this.api.history(address, cluster, before).pipe(
        tap((page) => {
          this.applyPage(page);
          this.historyLoaded.set(true);
          busy.set(false);
        }),
        catchError((error: unknown) => {
          this.historyError.set(apiErrorMessage(error));
          busy.set(false);
          return EMPTY;
        }),
      );
    });
  }

  private applyPage(page: HistoryPage): void {
    const shown = this.visible().length;
    // "Carregar mais" some na última página: o foco segue para a primeira linha nova
    if (this.historyLoaded() && !page.nextBefore) {
      rescueFocus(
        this.injector,
        () =>
          this.host.querySelectorAll<HTMLElement>('tbody tr a')[shown] ??
          this.find('.history-title'),
      );
    }
    this.transactions.update((items) => [...items, ...page.items]);
    this.nextBefore.set(page.nextBefore);
  }

  private reset(): void {
    this.overview.set(null);
    this.overviewError.set(null);
    this.loadingOverview.set(true);
    this.transactions.set([]);
    this.nextBefore.set(null);
    this.historyError.set(null);
    this.loadingHistory.set(true);
    this.loadingMore.set(false);
    this.refreshingOverview.set(false);
    this.historyLoaded.set(false);
    this.activeBar.set(0);
    this.filter.set('all');
  }
}
