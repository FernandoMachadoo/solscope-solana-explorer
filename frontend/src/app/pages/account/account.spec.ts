import { registerLocaleData } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest,
} from '@angular/common/http/testing';
import localePt from '@angular/common/locales/pt';
import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { stubBrowserApis } from '../../../testing/browser';
import {
  ADDRESS_A,
  ADDRESS_B,
  overview,
  page,
  signatureOf,
  transaction,
} from '../../../testing/fixtures';
import { ClusterStore } from '../../core/cluster-store';
import { TxSummary } from '../../core/models';
import { RecentSearches } from '../../core/recent-searches';
import { Account } from './account';

registerLocaleData(localePt);

const EMPTY_TEXT = 'Nenhuma transação encontrada';

describe('Account', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    stubBrowserApis();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: LOCALE_ID, useValue: 'pt-BR' },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => vi.unstubAllGlobals());

  function render(address: string) {
    const fixture = TestBed.createComponent(Account);
    fixture.componentRef.setInput('address', address);
    TestBed.tick();
    const element = fixture.nativeElement as HTMLElement;
    const show = (next: string) => {
      fixture.componentRef.setInput('address', next);
      TestBed.tick();
    };
    return { element, show };
  }

  const historyOf = (address: string): TestRequest =>
    http.expectOne((request) => request.url.endsWith(`/accounts/${address}/transactions`));
  const accountOf = (address: string): TestRequest =>
    http.expectOne((request) => request.url.endsWith(`/accounts/${address}`));

  function loadFirstPage(address: string): void {
    accountOf(address).flush(overview(address));
    historyOf(address).flush(page([signatureOf('a')], signatureOf('a')));
    TestBed.tick();
  }

  function clickLoadMore(element: HTMLElement): void {
    element.querySelector<HTMLButtonElement>('.more button')?.click();
    TestBed.tick();
  }

  it('A2: trocar de conta durante o carregamento mantém o estado de carregando', () => {
    const { element, show } = render(ADDRESS_A);
    const first = historyOf(ADDRESS_A);

    show(ADDRESS_B);

    expect(first.cancelled).toBe(true);
    expect(element.textContent).not.toContain(EMPTY_TEXT);
    expect(element.querySelector('.rows-skeleton')).not.toBeNull();
    expect(element.querySelector('.summary-skeleton')).not.toBeNull();
  });

  it('A2: trocar de rede durante o carregamento mantém o estado de carregando', () => {
    const { element } = render(ADDRESS_A);
    historyOf(ADDRESS_A);

    TestBed.inject(ClusterStore).select('mainnet-beta');
    TestBed.tick();

    expect(element.textContent).not.toContain(EMPTY_TEXT);
    expect(element.querySelector('.rows-skeleton')).not.toBeNull();
  });

  it('A3: "carregar mais" da conta anterior é cancelado e não se mistura à nova', () => {
    const { element, show } = render(ADDRESS_A);
    loadFirstPage(ADDRESS_A);
    clickLoadMore(element);
    const more = historyOf(ADDRESS_A);

    show(ADDRESS_B);

    expect(more.cancelled).toBe(true);
    historyOf(ADDRESS_B).flush(page([signatureOf('b')], signatureOf('b')));
    TestBed.tick();
    expect(element.querySelectorAll('tbody tr')).toHaveLength(1);
    expect(element.querySelector('.more button')?.hasAttribute('aria-disabled')).toBe(false);
  });

  it('acrescenta a página seguinte e mostra taxas e falhas', () => {
    const { element } = render(ADDRESS_A);
    loadFirstPage(ADDRESS_A);
    clickLoadMore(element);
    const more = historyOf(ADDRESS_A);
    expect(more.request.params.get('before')).toBe(signatureOf('a'));

    more.flush(page([signatureOf('c')]));
    TestBed.tick();

    expect(element.querySelectorAll('tbody tr')).toHaveLength(2);
    expect(element.textContent).toContain('0,00001 SOL');
    expect(element.textContent).toContain('2 carregadas, 0 com falha');
    expect(element.querySelector('.more')).toBeNull();
  });

  it('não consulta a API com um endereço inválido na rota', () => {
    const { element } = render('..%2Fhealth');

    http.expectNone(() => true);
    expect(element.textContent).toContain('Endereço inválido');
  });

  it('avisa que os tokens estão indisponíveis, mesmo sem nenhum, e repete só o saldo', () => {
    const { element } = render(ADDRESS_A);
    accountOf(ADDRESS_A).flush({ ...overview(ADDRESS_A), tokensUnavailable: true });
    historyOf(ADDRESS_A).flush(page([signatureOf('a')]));
    TestBed.tick();
    const panel = () => element.querySelector('.tokens-panel');
    expect(panel()?.textContent).toContain('Tokens indisponíveis');

    panel()?.querySelector('button')?.click();
    TestBed.tick();

    http.expectNone((request) => request.url.endsWith('/transactions'));
    accountOf(ADDRESS_A).flush(overview(ADDRESS_A));
    TestBed.tick();
    expect(panel()).toBeNull();
    expect(element.querySelectorAll('tbody tr')).toHaveLength(1);
  });

  it('marca a lista parcial e a lista cortada', () => {
    const { element } = render(ADDRESS_A);
    const tokens = [{ mint: ADDRESS_B, amount: 1, decimals: 0 }];
    accountOf(ADDRESS_A).flush({
      ...overview(ADDRESS_A),
      tokens,
      tokensUnavailable: true,
      tokensTruncated: true,
      tokenCount: 250,
    });
    historyOf(ADDRESS_A).flush(page([]));
    TestBed.tick();

    const text = element.querySelector('.tokens-panel')?.textContent?.replace(/\s+/g, ' ');
    expect(text).toContain('pode estar incompleta');
    expect(text).toContain('Mostrando os 1 maiores de 250');
  });

  it('repetir o "carregar mais" que falhou não reinicia a conta', () => {
    const { element } = render(ADDRESS_A);
    loadFirstPage(ADDRESS_A);
    clickLoadMore(element);
    historyOf(ADDRESS_A).flush({ message: 'RPC no limite' }, { status: 503, statusText: 'x' });
    TestBed.tick();

    element.querySelector<HTMLButtonElement>('.history-error button')?.click();
    TestBed.tick();

    http.expectNone((request) => request.url.endsWith(`/accounts/${ADDRESS_A}`));
    const again = historyOf(ADDRESS_A);
    expect(again.request.params.get('before')).toBe(signatureOf('a'));
    expect(element.querySelectorAll('tbody tr')).toHaveLength(1);
    again.flush(page([signatureOf('c')]));
    TestBed.tick();
    expect(element.querySelectorAll('tbody tr')).toHaveLength(2);
  });

  it('repete a primeira página do histórico quando ela falha', () => {
    const { element } = render(ADDRESS_A);
    accountOf(ADDRESS_A).flush(overview(ADDRESS_A));
    historyOf(ADDRESS_A).error(new ProgressEvent('x'));
    TestBed.tick();

    element.querySelector<HTMLButtonElement>('.history-error button')?.click();
    TestBed.tick();

    expect(element.querySelector('.rows-skeleton')).not.toBeNull();
    historyOf(ADDRESS_A).flush(page([signatureOf('a')]));
    TestBed.tick();
    expect(element.querySelectorAll('tbody tr')).toHaveLength(1);
  });

  it('os links do gráfico de fluxo têm nome próprio', () => {
    const { element } = render(ADDRESS_A);
    loadFirstPage(ADDRESS_A);

    expect(element.querySelector('.flow')?.getAttribute('role')).toBe('group');
    expect(element.querySelector('.flow__bar')?.getAttribute('aria-label')).toContain(
      'Entrada de +1 SOL',
    );
  });

  const textOf = (element: Element | null) => element?.textContent?.replace(/\s+/g, ' ').trim();

  function loadHistory(items: Partial<TxSummary>[]) {
    const view = render(ADDRESS_A);
    accountOf(ADDRESS_A).flush(overview(ADDRESS_A));
    historyOf(ADDRESS_A).flush({
      items: items.map((item, index) => ({ ...transaction(signatureOf('abc'[index])), ...item })),
      nextBefore: null,
    });
    TestBed.tick();
    const filter = (label: string) => {
      [...view.element.querySelectorAll<HTMLButtonElement>('.segmented button')]
        .find((button) => button.textContent?.trim() === label)!
        .click();
      TestBed.tick();
    };
    return { ...view, filter, rows: () => view.element.querySelectorAll('tbody tr') };
  }

  const MIXED: Partial<TxSummary>[] = [
    { direction: 'in', changeSol: 2 },
    { direction: 'out', changeSol: -0.5 },
    { direction: 'none', changeSol: 0, success: false },
  ];

  it('filtra por entradas, saídas e falhas', () => {
    const { filter, rows } = loadHistory(MIXED);
    expect(rows()).toHaveLength(3);

    filter('Entradas');
    expect(rows()).toHaveLength(1);
    expect(textOf(rows()[0])).toContain('+2 SOL');
    filter('Saídas');
    expect(textOf(rows()[0])).toContain('-0,5 SOL');
    filter('Falhas');
    expect(textOf(rows()[0])).toContain('falhou');
    filter('Todas');
    expect(rows()).toHaveLength(3);
  });

  it('avisa quando o filtro não encontra nada e o zera ao trocar de conta', () => {
    const { element, filter, show } = loadHistory([{ direction: 'in' }]);

    filter('Falhas');
    expect(element.textContent).toContain('Nenhuma transação com esse filtro');

    show(ADDRESS_B);
    expect(textOf(element.querySelector('.segmented [aria-pressed="true"]'))).toBe('Todas');
  });

  it('soma recebido, enviado e falhas, e desenha o fluxo em ordem cronológica', () => {
    const { element } = loadHistory(MIXED);

    const summary = textOf(element.querySelector('.summary'));
    expect(summary).toMatch(/Recebido\s*2 SOL/);
    expect(summary).toMatch(/Enviado\s*0,5 SOL/);
    expect(textOf(element.querySelector('.history-head'))).toContain('3 carregadas, 1 com falha');
    const bars = element.querySelectorAll('.flow__bar');
    expect(bars).toHaveLength(2);
    expect(bars[0].getAttribute('aria-label')).toContain('Saída de');
  });

  it('classifica os cinco programas mais usados e encurta nomes longos', () => {
    const { element } = loadHistory([
      { programs: ['System', ADDRESS_B, 'C', 'D', 'E', 'F'] },
      { programs: [ADDRESS_B] },
    ]);

    const ranks = element.querySelectorAll('.ranks li');
    expect(ranks).toHaveLength(5);
    expect(textOf(ranks[0])).toContain('Tokenk…3VQ5DA');
    expect(textOf(ranks[0])).toContain('2');
  });

  it('marca linhas parciais e esconde o fluxo sem variação de saldo', () => {
    const { element, rows } = loadHistory([
      { partial: true, direction: 'none', changeSol: 0, programs: [] },
    ]);

    expect(element.querySelector('.partial-note')).not.toBeNull();
    expect(element.querySelector('.flow')).toBeNull();
    const cells = [...rows()[0].querySelectorAll('td')].slice(1).map(textOf);
    expect(cells).toEqual(['—', 'sem detalhe', '—']);
    const summary = textOf(element.querySelector('.summary'));
    expect(summary).toMatch(/Recebido\s*—/);
    expect(summary).toMatch(/Enviado\s*—/);
  });

  it.each([
    [5 * 60, 'há 5 minutos'],
    [3 * 3600, 'há 3 horas'],
    [4 * 86400, 'há 4 dias'],
  ])('mostra o tempo relativo de %i segundos atrás', (secondsAgo, expected) => {
    const { rows } = loadHistory([{ blockTime: Math.floor(Date.now() / 1000) - secondsAgo }]);

    expect(textOf(rows()[0])).toContain(expected);
  });

  it('diz quantas transações entram nos totais quando só parte tem detalhe', () => {
    const { element } = loadHistory([{}, { partial: true, direction: 'none', changeSol: 0 }]);

    expect(textOf(element.querySelector('.summary'))).toContain('Parcial: 1 de 2 transações');
  });

  it('não apresenta zeros quando o histórico falha', () => {
    const { element } = render(ADDRESS_A);
    accountOf(ADDRESS_A).flush(overview(ADDRESS_A));
    historyOf(ADDRESS_A).error(new ProgressEvent('x'));
    TestBed.tick();

    const summary = textOf(element.querySelector('.summary'));
    expect(summary).toMatch(/Recebido\s*—\s*Histórico indisponível/);
    expect(summary).not.toContain('0 SOL');
    expect(element.textContent).not.toContain('0 carregadas');
  });

  it('anuncia o resultado do filtro numa região viva', () => {
    const { element, filter } = loadHistory(MIXED);
    const status = () => textOf(element.querySelector('.announcement'));
    expect(status()).toContain('3 transações exibidas, 1 com falha');

    filter('Falhas');
    expect(status()).toContain('1 transação exibida');
  });

  it('o fluxo tem uma só parada de Tab e as setas percorrem as barras', () => {
    const { element } = loadHistory(MIXED);
    document.body.appendChild(element);
    const bars = () => [...element.querySelectorAll<HTMLElement>('.flow__bar')];
    const stops = () => bars().map((bar) => bar.getAttribute('tabindex'));
    expect(stops()).toEqual(['0', '-1']);

    bars()[0].focus();
    bars()[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    TestBed.tick();

    expect(document.activeElement).toBe(bars()[1]);
    expect(stops()).toEqual(['-1', '0']);
    element.remove();
  });

  it('esgotado o "carregar mais", o foco vai para a primeira linha nova', () => {
    const { element } = render(ADDRESS_A);
    document.body.appendChild(element);
    loadFirstPage(ADDRESS_A);
    element.querySelector<HTMLElement>('.more button')?.focus();
    clickLoadMore(element);

    historyOf(ADDRESS_A).flush(page([signatureOf('c')]));
    TestBed.tick();

    expect(document.activeElement).toBe(element.querySelectorAll('tbody tr a')[1]);
    element.remove();
  });

  it('mostra "agora há pouco" no primeiro minuto', () => {
    const { rows } = loadHistory([{ blockTime: Math.floor(Date.now() / 1000) - 5 }]);

    expect(textOf(rows()[0])).toContain('agora há pouco');
  });

  it('mostra a lista vazia', () => {
    const { element } = loadHistory([]);

    expect(element.textContent).toContain(EMPTY_TEXT);
  });

  it('repete a conta que falhou sem refazer o histórico', () => {
    const { element } = render(ADDRESS_A);
    accountOf(ADDRESS_A).flush({ message: 'RPC fora' }, { status: 503, statusText: 'x' });
    historyOf(ADDRESS_A).flush(page([signatureOf('a')]));
    TestBed.tick();
    expect(element.textContent).toContain('RPC fora');

    element.querySelector<HTMLButtonElement>('.notice button')!.click();
    TestBed.tick();
    http.expectNone((request) => request.url.endsWith('/transactions'));
    accountOf(ADDRESS_A).flush(overview(ADDRESS_A));
    TestBed.tick();

    expect(element.textContent).not.toContain('RPC fora');
    expect(element.querySelector('.balance')).not.toBeNull();
  });

  it('lista os tokens e guarda a conta nas buscas recentes', () => {
    const { element } = render(ADDRESS_A);
    accountOf(ADDRESS_A).flush({
      ...overview(ADDRESS_A),
      tokens: [{ mint: ADDRESS_B, amount: 12.5, decimals: 6 }],
    });
    historyOf(ADDRESS_A).flush(page([]));
    TestBed.tick();

    expect(textOf(element.querySelector('.tokens li'))).toContain('12,5');
    expect(TestBed.inject(RecentSearches).items()).toEqual([ADDRESS_A]);
  });

  it.each([
    [{ executable: true }, 'Programa'],
    [{ exists: false }, 'Sem atividade'],
    [{}, 'Conta'],
  ])('identifica o tipo da conta %o', (changes, label) => {
    const { element } = render(ADDRESS_A);
    accountOf(ADDRESS_A).flush({ ...overview(ADDRESS_A), ...changes });
    historyOf(ADDRESS_A).flush(page([]));
    TestBed.tick();

    expect(textOf(element.querySelector('.eyebrow'))).toBe(`${label} · Devnet`);
  });
});
