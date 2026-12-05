import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { catchError, map, Observable, of, Subject, switchMap, tap } from 'rxjs';
import { ClusterStore } from '../core/cluster-store';
import { ACTIVE_ACCOUNTS } from '../core/examples';
import { Cluster, TxSummary } from '../core/models';
import { apiErrorMessage, SolanaApi } from '../core/solana-api';

const CANDIDATES = 3;

interface Attempt {
  signature: string | null;
  error: string | null;
}

/** Busca uma transação recente de uma conta movimentada e abre o detalhe. */
@Component({
  selector: 'app-demo-transaction',
  template: `
    <button type="button" class="btn" [attr.aria-disabled]="loading() || null" (click)="open()">
      {{
        loading()
          ? 'Buscando transação…'
          : error()
            ? 'Tentar novamente'
            : 'Ver transação de exemplo'
      }}
    </button>
    <span class="sr-only" role="status">{{ loading() ? 'Buscando transação…' : '' }}</span>
    @if (error(); as message) {
      <p role="alert">{{ message }}</p>
    }
  `,
  styles: `
    p {
      width: fit-content;
      margin-top: 8px;
      padding: 2px 8px;
      background: var(--bg);
      border-radius: 6px;
      color: var(--negative);
      font-size: 14px;
    }
  `,
})
export class DemoTransaction {
  private readonly api = inject(SolanaApi);
  private readonly router = inject(Router);
  private readonly clusters = inject(ClusterStore);
  private readonly request$ = new Subject<void>();

  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);

  constructor() {
    const destroyRef = inject(DestroyRef);
    toObservable(this.clusters.current)
      .pipe(
        tap(() => {
          this.loading.set(false);
          this.error.set(null);
        }),
        // Trocar de rede cancela a busca: a transação da rede anterior não serve mais
        switchMap((cluster) =>
          this.request$.pipe(
            tap(() => {
              this.loading.set(true);
              this.error.set(null);
            }),
            switchMap(() => this.find(cluster)),
          ),
        ),
        takeUntilDestroyed(destroyRef),
      )
      .subscribe(({ signature, error }) => {
        this.loading.set(false);
        this.error.set(error);
        if (signature) void this.router.navigate(['/tx', signature]);
      });
  }

  protected open(): void {
    if (this.loading()) return;
    this.request$.next();
  }

  /** Tenta a próxima conta quando a anterior falha ou não tem transações. */
  private find(cluster: Cluster, index = 0): Observable<Attempt> {
    return this.api.history(ACTIVE_ACCOUNTS[index], cluster, undefined, CANDIDATES).pipe(
      map(({ items }): Attempt => {
        const signature = pick(items);
        return { signature, error: signature ? null : 'Nenhuma transação recente nesta rede.' };
      }),
      catchError((error: unknown) => of({ signature: null, error: apiErrorMessage(error) })),
      switchMap((attempt) =>
        attempt.signature || index + 1 >= ACTIVE_ACCOUNTS.length
          ? of(attempt)
          : this.find(cluster, index + 1),
      ),
    );
  }
}

function pick(items: TxSummary[]): string | null {
  return (items.find((tx) => tx.success) ?? items[0])?.signature ?? null;
}
