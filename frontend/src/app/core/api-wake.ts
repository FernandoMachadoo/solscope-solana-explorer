import { HttpErrorResponse, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { finalize, tap } from 'rxjs';

export const SLOW_AFTER_MS = 4000;
/** Tempo típico para a hospedagem gratuita acordar. */
export const WAKE_ESTIMATE_S = 60;
/** A hospedagem gratuita hiberna depois desse tempo sem acesso. */
export const SLEEPS_AFTER_MS = 15 * 60_000;
// Respostas que o proxy da hospedagem devolve enquanto o servidor ainda não subiu
const NOT_AWAKE = [0, 502, 503, 504];

/** Acompanha a primeira resposta da API, que pode demorar com o servidor hibernando. */
@Injectable({ providedIn: 'root' })
export class ApiWake {
  private pending = 0;
  private awake = false;
  private answeredAt = 0;
  private startedAt = 0;
  private ticker: ReturnType<typeof setInterval> | undefined;

  /** Segundos de espera, ou null enquanto não há motivo para avisar. */
  readonly waitingSeconds = signal<number | null>(null);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stop());
  }

  started(): void {
    this.pending++;
    if (this.awake && Date.now() - this.answeredAt >= SLEEPS_AFTER_MS) this.awake = false;
    if (this.awake || this.ticker !== undefined) return;
    this.startedAt = Date.now();
    this.ticker = setInterval(() => {
      const elapsed = Date.now() - this.startedAt;
      if (elapsed >= SLOW_AFTER_MS) this.waitingSeconds.set(Math.floor(elapsed / 1000));
    }, 500);
  }

  answered(status: number): void {
    // Um 503 com a API já acordada é só a RPC no limite
    if (status === 0) this.awake = false;
    else if (!NOT_AWAKE.includes(status)) this.awake = true;
    if (this.awake) {
      this.answeredAt = Date.now();
      this.stop();
    }
  }

  finished(): void {
    this.pending--;
    if (this.pending === 0) this.stop();
  }

  private stop(): void {
    clearInterval(this.ticker);
    this.ticker = undefined;
    this.waitingSeconds.set(null);
  }
}

export const apiWakeInterceptor: HttpInterceptorFn = (request, next) => {
  const wake = inject(ApiWake);
  wake.started();
  return next(request).pipe(
    tap({
      next: (event) => {
        if (event instanceof HttpResponse) wake.answered(event.status);
      },
      error: (error: unknown) => {
        if (error instanceof HttpErrorResponse) wake.answered(error.status);
      },
    }),
    finalize(() => wake.finished()),
  );
};
