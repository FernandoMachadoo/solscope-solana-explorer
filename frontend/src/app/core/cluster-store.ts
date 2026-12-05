import { Location } from '@angular/common';
import { inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CanActivateFn, NavigationEnd, RedirectCommand, Router } from '@angular/router';
import { filter } from 'rxjs';
import { Cluster } from './models';
import { readStorage, writeStorage } from './storage';

const STORAGE_KEY = 'solscope.cluster';
export const CLUSTER_PARAM = 'cluster';

export function isCluster(value: unknown): value is Cluster {
  return value === 'devnet' || value === 'mainnet-beta';
}

/** A rede da URL manda; a preferência salva só vale quando o link não diz qual é. */
@Injectable({ providedIn: 'root' })
export class ClusterStore {
  private readonly router = inject(Router);
  private readonly selected = signal<Cluster>(this.initial(inject(Location).path()));

  readonly current = this.selected.asReadonly();

  constructor() {
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe((event) => {
        const cluster = this.fromUrl(event.urlAfterRedirects);
        // Abrir um link compartilhado não sobrescreve a preferência salva
        if (cluster) this.selected.set(cluster);
      });
  }

  select(cluster: Cluster): void {
    this.selected.set(cluster);
    writeStorage(STORAGE_KEY, cluster);
    void this.router.navigate([], {
      queryParams: { [CLUSTER_PARAM]: cluster },
      queryParamsHandling: 'merge',
    });
  }

  private initial(url: string): Cluster {
    const stored = readStorage(STORAGE_KEY);
    return this.fromUrl(url) ?? (isCluster(stored) ? stored : 'devnet');
  }

  private fromUrl(url: string): Cluster | null {
    const value: unknown = this.router.parseUrl(url).queryParams[CLUSTER_PARAM];
    return isCluster(value) ? value : null;
  }
}

/** Garante que toda URL diga a rede, completando ou corrigindo o parâmetro `cluster`. */
export const clusterGuard: CanActivateFn = (_route, state) => {
  const router = inject(Router);
  const clusters = inject(ClusterStore);
  const tree = router.parseUrl(state.url);
  if (isCluster(tree.queryParams[CLUSTER_PARAM])) return true;

  tree.queryParams = { ...tree.queryParams, [CLUSTER_PARAM]: clusters.current() };
  return new RedirectCommand(tree, { replaceUrl: !router.navigated });
};
