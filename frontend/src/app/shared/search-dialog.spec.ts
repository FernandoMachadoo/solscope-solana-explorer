import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { ADDRESS_A, ADDRESS_B, signatureOf } from '../../testing/fixtures';
import { ClusterStore } from '../core/cluster-store';
import { EXAMPLE_ACCOUNTS } from '../core/examples';
import { RecentSearches } from '../core/recent-searches';
import { SearchDialog } from './search-dialog';

describe('SearchDialog', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
  });

  function render() {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(SearchDialog);
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    TestBed.tick();
    const element = fixture.nativeElement as HTMLElement;
    const search = (value: string) => {
      const input = element.querySelector('input')!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
      element.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
      TestBed.tick();
    };
    const rows = () => [...element.querySelectorAll<HTMLButtonElement>('.row')];
    return { element, navigate, closed, search, rows };
  }

  it.each([
    [` ${ADDRESS_A} `, ['/conta', ADDRESS_A]],
    [signatureOf('a'), ['/tx', signatureOf('a')]],
  ])('fecha e abre a página de "%s"', (query, route) => {
    const { search, navigate, closed } = render();

    search(query);

    expect(navigate).toHaveBeenCalledWith(route);
    expect(closed).toHaveBeenCalled();
  });

  it('recusa uma busca inválida e continua aberto até ela ser corrigida', () => {
    const { element, search, navigate, closed } = render();

    search('abc');

    expect(element.querySelector('[role="alert"]')?.textContent).toContain('válidos');
    expect(navigate).not.toHaveBeenCalled();
    expect(closed).not.toHaveBeenCalled();
    const input = element.querySelector('input')!;
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toBe('dialog-search-error');
    search(ADDRESS_A);
    expect(element.querySelector('[role="alert"]')?.textContent?.trim()).toBe('');
  });

  it.each(['.backdrop', '.close'])('fecha ao clicar em %s', (selector) => {
    const { element, closed, navigate } = render();

    element.querySelector<HTMLElement>(selector)!.click();

    expect(closed).toHaveBeenCalledTimes(1);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('fecha com Esc', () => {
    const { closed } = render();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));

    expect(closed).toHaveBeenCalledTimes(1);
  });

  it('lista as buscas recentes antes dos exemplos e abre a escolhida', () => {
    TestBed.inject(RecentSearches).add(ADDRESS_B);
    const { element, rows, navigate } = render();

    expect(element.textContent).toContain('Buscas recentes');
    rows()[0].click();

    expect(navigate).toHaveBeenCalledWith(['/conta', ADDRESS_B]);
  });

  it('os exemplos seguem a rede atual', () => {
    const { element, rows, navigate } = render();
    expect(element.textContent).not.toContain('Buscas recentes');
    expect(element.textContent).toContain('USDC (devnet)');

    TestBed.inject(ClusterStore).select('mainnet-beta');
    TestBed.tick();

    expect(element.textContent).not.toContain('USDC (devnet)');
    navigate.mockClear();
    rows().at(-1)!.click();
    expect(navigate).toHaveBeenCalledWith(['/conta', EXAMPLE_ACCOUNTS['mainnet-beta'][2].address]);
  });
});
