import { registerLocaleData } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import localePt from '@angular/common/locales/pt';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { stubBrowserApis } from '../../../testing/browser';
import { ADDRESS_A, networkStats, signatureOf } from '../../../testing/fixtures';
import { ClusterStore } from '../../core/cluster-store';
import { MotionStore } from '../../core/motion-store';
import { POLL_MS } from '../../core/network-store';
import { RecentSearches } from '../../core/recent-searches';
import { Home } from './home';

registerLocaleData(localePt);

describe('Home', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    stubBrowserApis();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  async function render() {
    const fixture = TestBed.createComponent(Home);
    const http = TestBed.inject(HttpTestingController);
    const settle = async () => {
      TestBed.tick();
      await vi.advanceTimersByTimeAsync(0);
      TestBed.tick();
    };
    await settle();
    const element = fixture.nativeElement as HTMLElement;
    return { element, http, settle };
  }

  it('A4: troca os skeletons por um erro com nova tentativa', async () => {
    const { element, http, settle } = await render();
    expect(element.querySelectorAll('.skeleton').length).toBeGreaterThan(0);

    http.expectOne((request) => request.url.endsWith('/api/network')).error(new ProgressEvent('x'));
    await settle();

    expect(element.querySelectorAll('.skeleton')).toHaveLength(0);
    expect(element.querySelector('.network-notice')?.textContent).toContain('Tentar novamente');
    expect(element.querySelector('.badge')?.textContent).toContain('indisponível');

    element.querySelector<HTMLButtonElement>('.network-notice button')?.click();
    http.expectOne((request) => request.url.endsWith('/api/network')).flush(networkStats());
    await settle();

    expect(element.querySelector('.network-notice')).toBeNull();
    expect(element.querySelector('.badge')?.textContent).toContain('ao vivo');
  });

  const textOf = (element: Element | null) => element?.textContent?.replace(/\s+/g, ' ').trim();
  const isNetwork = (request: { url: string }) => request.url.endsWith('/api/network');

  async function renderLive(changes = {}) {
    const view = await render();
    view.http.expectOne(isNetwork).flush({ ...networkStats(), ...changes });
    await view.settle();
    return view;
  }

  async function search(value: string) {
    const view = await render();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const input = view.element.querySelector('input')!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    view.element.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await view.settle();
    return { ...view, navigate };
  }

  it.each([
    [` ${ADDRESS_A} `, ['/conta', ADDRESS_A]],
    [signatureOf('a'), ['/tx', signatureOf('a')]],
  ])('a busca "%s" abre a página certa', async (query, route) => {
    const { element, navigate } = await search(query);

    expect(navigate).toHaveBeenCalledWith(route);
    expect(element.querySelector('.hero .error')).toBeNull();
  });

  it('explica uma busca inválida sem navegar', async () => {
    const { element, navigate } = await search('abc');

    expect(textOf(element.querySelector('.hero .error'))).toContain('válidos');
    expect(navigate).not.toHaveBeenCalled();
  });

  it.each([
    [2 * 86400 + 3 * 3600, '2d 3h'],
    [3 * 3600 + 5 * 60, '3h 5min'],
    [60, '1min'],
  ])('mostra o tempo restante da época (%i s)', async (epochSecondsLeft, expected) => {
    const { element } = await renderLive({ epochSecondsLeft });

    expect(textOf(element.querySelector('.epoch dd'))).toBe(expected);
  });

  it('mostra os números ao vivo e os marca como antigos quando a atualização falha', async () => {
    const { element, http, settle } = await renderLive();
    expect(textOf(element.querySelector('.badge'))).toContain('Devnet ao vivo · 2.000 TPS');
    expect(element.querySelectorAll('.stat')).toHaveLength(4);

    await vi.advanceTimersByTimeAsync(POLL_MS);
    http.expectOne(isNetwork).error(new ProgressEvent('x'));
    await settle();

    expect(textOf(element.querySelector('.badge'))).toContain('dados desatualizados');
    expect(textOf(element.querySelector('.network-notice'))).toContain('última resposta recebida');
    expect(element.querySelectorAll('.stat')).toHaveLength(4);
  });

  it('segue a rede escolhida nos exemplos e no selo', async () => {
    const { element, settle } = await render();

    TestBed.inject(ClusterStore).select('mainnet-beta');
    await settle();

    expect(textOf(element.querySelector('.badge'))).toContain('Mainnet');
    expect(textOf(element.querySelector('.chips'))).not.toContain('USDC (devnet)');
  });

  it('em pausa, não consulta de novo nem avança o slot, e retoma depois', async () => {
    const { element, http, settle } = await renderLive();
    const motion = TestBed.inject(MotionStore);
    motion.toggle();
    await settle();

    await vi.advanceTimersByTimeAsync(POLL_MS * 5);
    await settle();

    http.expectNone(isNetwork);
    expect(textOf(element.querySelector('.badge'))).toContain('atualização pausada');
    expect(textOf(element.querySelector('.stats'))).toContain('1.000');

    motion.toggle();
    await settle();
    http.expectOne(isNetwork).flush(networkStats(5000));
    await settle();
    expect(textOf(element.querySelector('.badge'))).toContain('ao vivo');
  });

  it('lista as buscas recentes', async () => {
    TestBed.inject(RecentSearches).add(ADDRESS_A);

    const { element } = await render();

    expect(element.querySelector('.recent a')?.getAttribute('href')).toBe(`/conta/${ADDRESS_A}`);
  });
});
