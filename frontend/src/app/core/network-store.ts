import { computed, DestroyRef, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import {
  catchError,
  EMPTY,
  exhaustMap,
  filter,
  finalize,
  fromEvent,
  merge,
  Subject,
  switchMap,
  tap,
  timeout,
  timer,
} from 'rxjs';
import { ClusterStore } from './cluster-store';
import { NetworkStats } from './models';
import { MotionStore } from './motion-store';
import { apiErrorMessage, SolanaApi } from './solana-api';

export const POLL_MS = 8000;
/** Folga para o cold start da hospedagem gratuita, que pode passar de um minuto. */
export const REQUEST_TIMEOUT_MS = 90_000;
/** Sem resposta nova por esse tempo, os dados deixam de ser apresentados como ao vivo. */
export const STALE_AFTER_MS = 25_000;
const TICK_MS = 200;

@Injectable({ providedIn: 'root' })
export class NetworkStore {
  private readonly api = inject(SolanaApi);
  private readonly clusters = inject(ClusterStore);
  private readonly motion = inject(MotionStore);
  private readonly retry$ = new Subject<void>();
  private receivedAt = 0;
  /** Última vez em que a aba voltou a ficar visível: o tempo oculto não conta como silêncio. */
  private visibleSince = 0;

  readonly stats = signal<NetworkStats | null>(null);
  /** Mensagem da última consulta, quando ela falhou. */
  readonly error = signal<string | null>(null);
  readonly unavailable = computed(() => this.error() !== null);
  /** Há dados na tela, mas eles não são recentes. */
  readonly stale = signal(false);
  readonly loading = signal(false);
  /** Avança entre as consultas, no ritmo medido da rede, para o contador não ficar parado. */
  readonly liveSlot = signal(0);

  constructor() {
    toObservable(this.clusters.current)
      .pipe(
        tap(() => this.reset()),
        // Trocar de rede cancela a consulta em andamento
        switchMap((cluster) =>
          merge(
            merge(timer(0, POLL_MS), fromEvent(document, 'visibilitychange')).pipe(
              // Em pausa, só busca o que ainda não está na tela
              filter(() => !this.motion.paused() || this.stats() === null),
            ),
            this.retry$,
          ).pipe(
            filter(() => !document.hidden),
            // Uma consulta lenta termina antes da próxima começar, em vez de ser cancelada
            exhaustMap(() => {
              this.loading.set(true);
              return this.api.network(cluster).pipe(
                timeout(REQUEST_TIMEOUT_MS),
                tap((stats) => this.receive(stats)),
                catchError((error: unknown) => {
                  this.error.set(apiErrorMessage(error));
                  this.stale.set(this.stats() !== null);
                  return EMPTY;
                }),
                finalize(() => this.loading.set(false)),
              );
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe();

    let wasPaused = this.motion.paused();
    effect(() => {
      const paused = this.motion.paused();
      if (wasPaused && !paused) untracked(() => this.resume());
      wasPaused = paused;
    });

    const ticker = setInterval(() => this.tick(), TICK_MS);
    const onVisibility = () => {
      if (!document.hidden) this.visibleSince = Date.now();
    };
    document.addEventListener('visibilitychange', onVisibility);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(ticker);
      document.removeEventListener('visibilitychange', onVisibility);
    });
  }

  retry(): void {
    this.retry$.next();
  }

  /** O contador continua de onde parou, e o tempo em pausa não conta como silêncio da rede. */
  private resume(): void {
    const stats = this.stats();
    if (stats) {
      this.visibleSince = Date.now();
      this.receivedAt = Date.now() - (this.liveSlot() - stats.slot) * stats.slotMs;
    }
    this.retry();
  }

  private receive(stats: NetworkStats): void {
    this.receivedAt = Date.now();
    this.stats.set(stats);
    this.error.set(null);
    this.stale.set(false);
    this.liveSlot.set(stats.slot);
  }

  private reset(): void {
    this.stats.set(null);
    this.error.set(null);
    this.stale.set(false);
    this.liveSlot.set(0);
  }

  private tick(): void {
    const stats = this.stats();
    // Com a aba oculta não há consultas, então a falta de resposta não diz nada
    if (!stats || this.stale() || this.motion.paused() || document.hidden) return;
    const now = Date.now();
    if (now - Math.max(this.receivedAt, this.visibleSince) > STALE_AFTER_MS) {
      this.stale.set(true);
    } else if (stats.slotMs > 0) {
      this.liveSlot.set(stats.slot + Math.floor((now - this.receivedAt) / stats.slotMs));
    }
  }
}
