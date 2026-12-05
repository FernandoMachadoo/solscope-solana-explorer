import {
  afterNextRender,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { ClusterStore } from './core/cluster-store';
import { Cluster } from './core/models';
import { MotionStore } from './core/motion-store';
import { NetworkStore } from './core/network-store';
import { ThemeStore } from './core/theme-store';
import { Wallet } from './core/wallet';
import { ColdStart } from './shared/cold-start';
import { focusElement, rescueFocus } from './shared/focus';
import { Identicon } from './shared/identicon';
import { SearchDialog } from './shared/search-dialog';
import { ShortenPipe } from './shared/shorten.pipe';

@Component({
  imports: [ColdStart, Identicon, RouterLink, RouterOutlet, SearchDialog, ShortenPipe],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
  host: { '(document:keydown)': 'handleShortcut($event)' },
})
export class App {
  private readonly router = inject(Router);
  protected readonly clusters = inject(ClusterStore);
  protected readonly network = inject(NetworkStore);
  protected readonly wallet = inject(Wallet);
  protected readonly theme = inject(ThemeStore);
  protected readonly motion = inject(MotionStore);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly main = viewChild.required<ElementRef<HTMLElement>>('content');
  private readonly topbar = viewChild.required<ElementRef<HTMLElement>>('topbar');

  protected readonly searchOpen = signal(false);
  protected readonly announcement = signal('');

  protected readonly options: { value: Cluster; label: string }[] = [
    { value: 'devnet', label: 'Devnet' },
    { value: 'mainnet-beta', label: 'Mainnet' },
  ];

  constructor() {
    const destroyRef = inject(DestroyRef);
    let path: string | undefined;
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe((event) => {
        const next = event.urlAfterRedirects.split(/[?#]/)[0];
        // A primeira carga fica como o navegador deixa; trocar só a query (rede) não muda de tela
        if (path !== undefined && next !== path) {
          afterNextRender(() => this.focusScreen(), { injector: this.injector });
        }
        path = next;
      });

    afterNextRender(() => {
      // A altura da barra fixa varia com a largura; o CSS a usa para não cobrir o foco
      const bar = this.topbar().nativeElement;
      const root = document.documentElement;
      const observer = new ResizeObserver(() =>
        root.style.setProperty('--topbar-height', `${bar.offsetHeight}px`),
      );
      observer.observe(bar);
      destroyRef.onDestroy(() => observer.disconnect());
    });
  }

  protected selectCluster(cluster: Cluster): void {
    this.clusters.select(cluster);
    const label = this.options.find((option) => option.value === cluster)?.label;
    this.announcement.set(`Rede: ${label}`);
  }

  protected dismissWalletError(): void {
    rescueFocus(this.injector, () => this.walletFallback());
    this.wallet.dismissError();
  }

  protected async disconnect(): Promise<void> {
    // O botão só some quando a Phantom responde, o que pode levar mais de um quadro
    await this.wallet.disconnect();
    rescueFocus(this.injector, () => this.walletFallback());
  }

  private walletFallback(): HTMLElement {
    const connect = this.host.querySelector<HTMLElement>('.actions .btn--primary');
    return connect ?? this.main().nativeElement;
  }

  private focusScreen(): void {
    const main = this.main().nativeElement;
    focusElement(main.querySelector('h1') ?? main, { preventScroll: true });
  }

  protected handleShortcut(event: KeyboardEvent): void {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      this.searchOpen.update((open) => !open);
    }
  }

  /** Com `base href`, a âncora sozinha recarregaria a página inicial. */
  protected skipToContent(event: Event, content: HTMLElement): void {
    event.preventDefault();
    content.focus();
  }

  protected async connect(): Promise<void> {
    if (this.wallet.connecting()) return;
    const address = await this.wallet.connect();
    if (address) await this.router.navigate(['/conta', address]);
  }
}
