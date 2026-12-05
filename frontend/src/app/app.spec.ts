import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { stubBrowserApis } from '../testing/browser';
import { ADDRESS_A } from '../testing/fixtures';
import { installPhantom, removePhantom } from '../testing/phantom';
import { App } from './app';
import { ClusterStore } from './core/cluster-store';
import { MOTION_KEY } from './core/motion-store';

describe('App', () => {
  beforeEach(() => {
    localStorage.clear();
    stubBrowserApis();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    removePhantom();
    vi.unstubAllGlobals();
  });

  async function render() {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(App);
    const element = fixture.nativeElement as HTMLElement;
    // `whenStable` esperaria as consultas pendentes da rede, que não respondem aqui
    const settle = async () => {
      await new Promise((resolve) => setTimeout(resolve));
      TestBed.tick();
    };
    const click = async (selector: string) => {
      element.querySelector<HTMLElement>(selector)!.click();
      await settle();
    };
    await settle();
    return { element, navigate, settle, click };
  }

  const shortcut = (init: KeyboardEventInit) =>
    document.dispatchEvent(new KeyboardEvent('keydown', { cancelable: true, ...init }));

  it.each([{ ctrlKey: true }, { metaKey: true }])(
    'abre e fecha a busca com o atalho %o, deixando o fundo inerte',
    async (modifier) => {
      const { element, settle } = await render();

      shortcut({ key: 'K', ...modifier });
      await settle();
      expect(element.querySelector('app-search-dialog')).not.toBeNull();
      expect(element.querySelector('main')?.hasAttribute('inert')).toBe(true);

      shortcut({ key: 'k', ...modifier });
      await settle();
      expect(element.querySelector('app-search-dialog')).toBeNull();
      expect(element.querySelector('main')?.hasAttribute('inert')).toBe(false);
    },
  );

  it('abre a busca pelo botão e ignora a tecla sem modificador', async () => {
    const { element, settle, click } = await render();
    shortcut({ key: 'k' });
    await settle();
    expect(element.querySelector('app-search-dialog')).toBeNull();

    await click('.search-trigger');
    expect(element.querySelector('app-search-dialog')).not.toBeNull();

    await click('app-search-dialog .close');
    expect(element.querySelector('app-search-dialog')).toBeNull();
  });

  it('troca a rede e o tema pela barra superior', async () => {
    const { element, click } = await render();
    const toggle = () => element.querySelector('.theme-toggle')?.getAttribute('aria-label');
    // O stub de matchMedia responde "claro"
    expect(toggle()).toBe('Usar tema escuro');

    await click('.theme-toggle');
    await click('.segmented button:last-child');

    expect(toggle()).toBe('Usar tema claro');
    expect(TestBed.inject(ClusterStore).current()).toBe('mainnet-beta');
    expect(element.querySelector('.segmented [aria-pressed="true"]')?.textContent).toContain(
      'Mainnet',
    );
  });

  it('pausa as animações pela barra e guarda a escolha', async () => {
    const { element, click } = await render();
    const button = () => element.querySelector('.motion-toggle')!;
    expect(button().getAttribute('aria-pressed')).toBe('false');

    await click('.motion-toggle');

    expect(button().getAttribute('aria-pressed')).toBe('true');
    expect(document.documentElement.dataset['motion']).toBe('paused');
    expect(localStorage.getItem(MOTION_KEY)).toBe('paused');
    await click('.motion-toggle');
    expect(document.documentElement.dataset['motion']).toBe('running');
  });

  it('o link de pular leva o foco ao conteúdo', async () => {
    const { element, click } = await render();
    document.body.appendChild(element);

    await click('.skip-link');

    expect(document.activeElement).toBe(element.querySelector('main'));
    element.remove();
  });

  it('sem a Phantom, oferece a instalação', async () => {
    const { element } = await render();

    expect(element.querySelector('.actions a[target="_blank"]')?.textContent).toContain(
      'Instalar Phantom',
    );
  });

  it('conecta a carteira, abre a conta e permite sair', async () => {
    installPhantom(ADDRESS_A);
    const { element, navigate, click } = await render();

    await click('.actions .btn--primary');

    expect(navigate).toHaveBeenCalledWith(['/conta', ADDRESS_A]);
    expect(element.querySelector('.wallet')?.textContent).toContain('Vote…1111');
    await click('.actions .wallet + button');
    expect(element.querySelector('.wallet')).toBeNull();
  });

  it('mostra a recusa da carteira, sem navegar, e deixa fechar o aviso', async () => {
    const { provider } = installPhantom(ADDRESS_A);
    provider.connect.mockRejectedValue({ code: 4001 });
    const { element, navigate, click } = await render();

    await click('.actions .btn--primary');

    expect(element.querySelector('.wallet-error')?.textContent).toContain('cancelada');
    expect(navigate).not.toHaveBeenCalled();
    await click('.wallet-error button');
    expect(element.querySelector('.wallet-error')).toBeNull();
  });
});
