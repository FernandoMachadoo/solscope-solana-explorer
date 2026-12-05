import { Location } from '@angular/common';
import { provideLocationMocks } from '@angular/common/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, RouterLink, withRouterConfig } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { ADDRESS_A } from '../../testing/fixtures';
import { routes } from '../app.routes';
import { ClusterStore } from './cluster-store';

@Component({ imports: [RouterLink], template: `<a routerLink="/">Início</a>` })
class Page {}

describe('A5: rede na URL', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter(
          // Mesmas rotas e guardas do app, sem carregar as páginas reais
          routes.map((route) =>
            route.loadComponent ? { ...route, loadComponent: undefined, component: Page } : route,
          ),
          withRouterConfig({ defaultQueryParamsHandling: 'preserve' }),
        ),
        provideLocationMocks(),
      ],
    });
  });

  async function setup(url: string) {
    const store = TestBed.inject(ClusterStore);
    const harness = await RouterTestingHarness.create(url);
    return { store, harness, router: TestBed.inject(Router) };
  }

  it('um link compartilhado abre na rede indicada, sem mudar a preferência salva', async () => {
    const { store, router } = await setup(`/conta/${ADDRESS_A}?cluster=mainnet-beta`);

    expect(store.current()).toBe('mainnet-beta');
    expect(router.url).toBe(`/conta/${ADDRESS_A}?cluster=mainnet-beta`);
    expect(localStorage.getItem('solscope.cluster')).toBeNull();
  });

  it('lê a rede da URL inicial antes da primeira navegação', () => {
    TestBed.inject(Location).go(`/conta/${ADDRESS_A}?cluster=mainnet-beta`);

    expect(TestBed.inject(ClusterStore).current()).toBe('mainnet-beta');
  });

  it('completa a URL com a preferência salva', async () => {
    localStorage.setItem('solscope.cluster', 'mainnet-beta');

    const { router } = await setup(`/conta/${ADDRESS_A}`);

    expect(router.url).toBe(`/conta/${ADDRESS_A}?cluster=mainnet-beta`);
  });

  it('corrige um valor inválido', async () => {
    const { store, router } = await setup('/?cluster=testnet');

    expect(store.current()).toBe('devnet');
    expect(router.url).toBe('/?cluster=devnet');
  });

  it('trocar de rede atualiza a URL, e links internos a mantêm', async () => {
    const { store, harness, router } = await setup(`/conta/${ADDRESS_A}`);

    store.select('mainnet-beta');
    await harness.fixture.whenStable();

    expect(router.url).toBe(`/conta/${ADDRESS_A}?cluster=mainnet-beta`);
    const link = harness.routeNativeElement?.querySelector('a');
    expect(link?.getAttribute('href')).toBe('/?cluster=mainnet-beta');

    await router.navigate(['/']);
    expect(router.url).toBe('/?cluster=mainnet-beta');
  });

  it('voltar no histórico restaura a rede daquela URL', async () => {
    const { store, harness, router } = await setup(`/conta/${ADDRESS_A}?cluster=devnet`);
    router.setUpLocationChangeListener();
    await harness.navigateByUrl(`/conta/${ADDRESS_A}?cluster=mainnet-beta`);
    expect(store.current()).toBe('mainnet-beta');

    TestBed.inject(Location).back();

    await vi.waitFor(() => expect(store.current()).toBe('devnet'));
  });
});
