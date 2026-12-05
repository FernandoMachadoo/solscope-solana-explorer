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
import { catchError, of, switchMap, tap } from 'rxjs';
import { ClusterStore } from '../../core/cluster-store';
import { logKind } from '../../core/log-kind';
import { TxDetail } from '../../core/models';
import { isSignature } from '../../core/query';
import { apiErrorMessage, SolanaApi } from '../../core/solana-api';
import { CopyButton } from '../../shared/copy-button';
import { rescueFocus } from '../../shared/focus';
import { Identicon } from '../../shared/identicon';
import { ProgramNamePipe } from '../../shared/program-name.pipe';
import { ShortenPipe } from '../../shared/shorten.pipe';
import { SolPipe } from '../../shared/sol.pipe';

@Component({
  imports: [
    CopyButton,
    DatePipe,
    DecimalPipe,
    Identicon,
    ProgramNamePipe,
    RouterLink,
    ShortenPipe,
    SolPipe,
  ],
  selector: 'app-transaction',
  styleUrl: './transaction.scss',
  templateUrl: './transaction.html',
})
export class Transaction {
  private readonly api = inject(SolanaApi);
  protected readonly clusters = inject(ClusterStore);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly rendered = signal(false);

  readonly signature = input.required<string>();
  protected readonly invalid = computed(() => !isSignature(this.signature()));

  protected readonly tx = signal<TxDetail | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);

  protected readonly senders = computed(() =>
    (this.tx()?.balanceChanges ?? []).filter((change) => change.changeSol < 0),
  );
  protected readonly receivers = computed(() =>
    (this.tx()?.balanceChanges ?? []).filter((change) => change.changeSol > 0),
  );
  protected readonly logs = computed(() =>
    (this.tx()?.logs ?? []).map((text) => ({ text, kind: logKind(text) })),
  );

  /** Sem destinatário e com a única saída igual à taxa, nada além dela saiu. */
  protected readonly onlyFee = computed(() => {
    const [sender, ...others] = this.senders();
    const fee = this.tx()?.feeSol ?? 0;
    return !!sender && others.length === 0 && Math.abs(sender.changeSol + fee) < 1e-12;
  });

  /** Texto da região viva da tela, que começa vazia para as mudanças serem anunciadas. */
  protected readonly announcement = computed(() => {
    if (!this.rendered() || this.invalid()) return '';
    if (this.loading()) return 'Carregando a transação…';
    const tx = this.tx();
    if (!tx) return '';
    return tx.success ? 'Transação confirmada' : 'Transação falhou';
  });

  private readonly attempt = signal(0);
  private readonly target = computed(() => ({
    signature: this.signature(),
    cluster: this.clusters.current(),
    attempt: this.attempt(),
  }));

  constructor() {
    afterNextRender(() => this.rendered.set(true));
    toObservable(this.target)
      .pipe(
        tap(() => {
          this.tx.set(null);
          this.error.set(null);
          this.loading.set(true);
        }),
        switchMap(({ signature, cluster }) => {
          if (!isSignature(signature)) return of(null);
          return this.api.transaction(signature, cluster).pipe(
            catchError((error: unknown) => {
              this.error.set(apiErrorMessage(error));
              return of(null);
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((tx) => {
        this.tx.set(tx);
        this.loading.set(false);
      });
  }

  protected retry(): void {
    // O aviso e o botão saem da tela assim que a nova consulta começa
    rescueFocus(this.injector, () => this.host.querySelector('h1'));
    this.attempt.update((value) => value + 1);
  }
}
