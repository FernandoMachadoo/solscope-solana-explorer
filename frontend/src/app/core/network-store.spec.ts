import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { networkStats } from '../../testing/fixtures';
import { ClusterStore } from './cluster-store';
import { NetworkStore, POLL_MS, REQUEST_TIMEOUT_MS, STALE_AFTER_MS } from './network-store';

describe('NetworkStore', () => {
  let store: NetworkStore;
  let http: HttpTestingController;

  const pending = () => http.match((request) => request.url.endsWith('/api/network'));
  const advance = async (ms: number) => {
    await vi.advanceTimersByTimeAsync(ms);
    TestBed.tick();
  };

  beforeEach(async () => {
    vi.useFakeTimers();
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    store = TestBed.inject(NetworkStore);
    http = TestBed.inject(HttpTestingController);
    TestBed.tick();
    await advance(0);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.useRealTimers();
  });

  it('A1: não cancela uma consulta lenta quando chega o próximo ciclo', async () => {
    const [first, ...others] = pending();
    expect(others).toHaveLength(0);

    await advance(POLL_MS * 5);

    expect(first.cancelled).toBe(false);
    expect(pending()).toHaveLength(0);

    first.flush(networkStats(1234));
    expect(store.stats()?.slot).toBe(1234);
  });

  it('A1: trocar de rede cancela a consulta anterior', async () => {
    const [first] = pending();

    TestBed.inject(ClusterStore).select('mainnet-beta');
    TestBed.tick();
    await advance(0);

    expect(first.cancelled).toBe(true);
    expect(pending()[0].request.params.get('cluster')).toBe('mainnet-beta');
  });

  it('A4: sinaliza a API fora do ar e permite tentar de novo', async () => {
    pending()[0].error(new ProgressEvent('error'));

    expect(store.unavailable()).toBe(true);
    expect(store.error()).toContain('Não foi possível falar com a API');
    expect(store.stats()).toBeNull();

    store.retry();
    pending()[0].flush(networkStats());

    expect(store.unavailable()).toBe(false);
    expect(store.stats()).not.toBeNull();
  });

  it('A4: dados antigos deixam de ser ao vivo depois de uma falha', async () => {
    pending()[0].flush(networkStats(1000));
    await advance(POLL_MS);
    pending()[0].flush('Too many requests', { status: 429, statusText: 'Too Many Requests' });

    expect(store.stale()).toBe(true);
    expect(store.error()).toContain('Muitas requisições');
    const frozen = store.liveSlot();
    await advance(2000);
    expect(store.liveSlot()).toBe(frozen);
  });

  it('A4: dados antigos deixam de ser ao vivo quando a API não responde', async () => {
    pending()[0].flush(networkStats(1000));

    await advance(STALE_AFTER_MS + 1000);

    expect(store.stale()).toBe(true);
    pending()[0].flush(networkStats(2000));
    expect(store.stale()).toBe(false);
  });

  it('A4: uma consulta sem resposta expira e vira erro', async () => {
    const [hung] = pending();

    await advance(REQUEST_TIMEOUT_MS + 1);

    expect(hung.cancelled).toBe(true);
    expect(store.unavailable()).toBe(true);
  });

  it('não marca dados como antigos enquanto a aba está oculta, nem ao voltar', async () => {
    pending()[0].flush(networkStats(1000));
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);

    await advance(STALE_AFTER_MS * 3);
    expect(store.stale()).toBe(false);

    hidden.mockReturnValue(false);
    document.dispatchEvent(new Event('visibilitychange'));
    await advance(1000);
    expect(store.stale()).toBe(false);
    expect(pending()).toHaveLength(1);
    hidden.mockRestore();
  });
});
