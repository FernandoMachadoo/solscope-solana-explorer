import { registerLocaleData } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import localePt from '@angular/common/locales/pt';
import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ADDRESS_A, ADDRESS_B, signatureOf, txDetail } from '../../../testing/fixtures';
import { ClusterStore } from '../../core/cluster-store';
import { TxDetail } from '../../core/models';
import { Transaction } from './transaction';

registerLocaleData(localePt);

const DETAIL: TxDetail = { ...txDetail(signatureOf('a')), logs: ['Program log: oi'] };

describe('Transaction', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: LOCALE_ID, useValue: 'pt-BR' },
      ],
    });
  });

  function render() {
    const fixture = TestBed.createComponent(Transaction);
    fixture.componentRef.setInput('signature', signatureOf('a'));
    TestBed.tick();
    const element = fixture.nativeElement as HTMLElement;
    const request = () => TestBed.inject(HttpTestingController).expectOne(() => true);
    return { fixture, element, request };
  }

  it('avisa quando a API cortou os logs', () => {
    const { element, request } = render();

    request().flush({ ...DETAIL, logsTruncated: true });
    TestBed.tick();

    expect(element.querySelector('.terminal .panel-head')?.textContent).toContain('cortou');
  });

  it('mostra o erro e permite tentar de novo', () => {
    const { element, request } = render();
    request().flush({ message: 'Não encontrada.' }, { status: 404, statusText: 'x' });
    TestBed.tick();
    expect(element.textContent).toContain('Não encontrada.');

    element.querySelector('button.btn:not(.copy)')?.dispatchEvent(new Event('click'));
    TestBed.tick();
    request().flush(DETAIL);
    TestBed.tick();

    expect(element.querySelector('[role="alert"]')).toBeNull();
    expect(element.querySelector('.terminal .panel-head')?.textContent).not.toContain('cortou');
  });

  const textOf = (element: Element | null) => element?.textContent?.replace(/\s+/g, ' ').trim();

  function show(changes: Partial<TxDetail>) {
    const view = render();
    view.request().flush({ ...DETAIL, ...changes });
    TestBed.tick();
    return view;
  }

  it('mostra carregamento e depois o resumo', () => {
    const { element, request } = render();
    expect(element.querySelector('.skeleton-stack')).not.toBeNull();

    request().flush({ ...DETAIL, slot: 1234567, blockTime: 1_700_000_000 });
    TestBed.tick();

    expect(element.querySelector('.skeleton-stack')).toBeNull();
    const facts = textOf(element.querySelector('.facts'));
    expect(facts).toContain('/11/2023');
    expect(facts).toContain('1.234.567');
    expect(facts).toContain('0,000005 SOL');
    expect(textOf(element.querySelector('.status'))).toBe('Confirmada');
  });

  it('separa quem pagou de quem recebeu', () => {
    const { element } = show({
      balanceChanges: [
        { address: ADDRESS_A, changeSol: -1.5, signer: true },
        { address: ADDRESS_B, changeSol: 1.5, signer: false },
      ],
    });

    const [senders, receivers] = element.querySelectorAll('.flow__side');
    expect(textOf(senders)).toContain('assinante');
    expect(textOf(senders)).toContain('-1,5 SOL');
    expect(textOf(receivers)).toContain('+1,5 SOL');
    expect(receivers.querySelector('a')?.getAttribute('href')).toBe(`/conta/${ADDRESS_B}`);
  });

  it('diz quando um dos lados não tem contas', () => {
    const { element } = show({
      balanceChanges: [{ address: ADDRESS_A, changeSol: -1, signer: true }],
    });

    expect(textOf(element.querySelectorAll('.flow__side')[1])).toContain(
      'Nenhuma conta recebeu SOL',
    );
    expect(element.querySelector('.flow__beam')).toBeNull();
  });

  it('diz quando só a taxa saiu', () => {
    const { element } = show({
      feeSol: 0.000005,
      balanceChanges: [{ address: ADDRESS_A, changeSol: -0.000005, signer: true }],
    });

    expect(textOf(element.querySelectorAll('.flow__side')[1])).toBe(
      'Chegou em Só a taxa de rede foi debitada',
    );
  });

  it('abrevia o programa desconhecido e o liga à conta dele', () => {
    const { element } = show({ instructions: [{ program: ADDRESS_B, type: null }] });

    const link = element.querySelector('.steps a')!;
    expect(textOf(link)).toBe('Tokenk…3VQ5DA');
    expect(link.getAttribute('title')).toBe(ADDRESS_B);
    expect(link.getAttribute('href')).toBe(`/conta/${ADDRESS_B}`);
  });

  it('mostra a falha, as instruções e os logs classificados', () => {
    const { element } = show({
      success: false,
      error: 'custom program error: 0x1',
      instructions: [
        { program: 'System', type: 'transfer' },
        { program: ADDRESS_B, type: null },
      ],
      logs: [`Program ${ADDRESS_A} invoke [1]`, `Program ${ADDRESS_A} failed: erro`],
    });

    expect(textOf(element.querySelector('.status'))).toBe('Falhou');
    expect(textOf(element.querySelector('[role="alert"]'))).toBe('custom program error: 0x1');
    const steps = element.querySelectorAll('.steps li');
    expect(textOf(steps[0])).toContain('transfer');
    expect(textOf(steps[1])).toContain('não decodificada');
    expect(element.querySelectorAll('.line--invoke')).toHaveLength(1);
    expect(element.querySelectorAll('.line--failed')).toHaveLength(1);
  });

  it('não consulta a API com uma assinatura inválida na rota', () => {
    const fixture = TestBed.createComponent(Transaction);
    fixture.componentRef.setInput('signature', '..%2Fhealth');
    TestBed.tick();

    TestBed.inject(HttpTestingController).expectNone(() => true);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('inválida');
  });

  it('trocar de rede ou de assinatura cancela a consulta anterior', () => {
    const { fixture, element, request } = render();
    const first = request();

    TestBed.inject(ClusterStore).select('mainnet-beta');
    TestBed.tick();
    expect(first.cancelled).toBe(true);
    const second = request();
    expect(second.request.params.get('cluster')).toBe('mainnet-beta');

    fixture.componentRef.setInput('signature', signatureOf('b'));
    TestBed.tick();

    expect(second.cancelled).toBe(true);
    expect(request().request.url).toContain(signatureOf('b'));
    expect(element.querySelector('.skeleton-stack')).not.toBeNull();
  });
});
