import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ADDRESS_A, signatureOf } from '../../testing/fixtures';
import { logKind } from './log-kind';
import { routeForQuery } from './query';
import { apiErrorMessage, SolanaApi } from './solana-api';

describe('routeForQuery', () => {
  it('separa endereço de assinatura e recusa o resto', () => {
    expect(routeForQuery(` ${ADDRESS_A} `)).toEqual(['/conta', ADDRESS_A]);
    expect(routeForQuery(signatureOf('a'))).toEqual(['/tx', signatureOf('a')]);
    expect(routeForQuery('a'.repeat(50))).toBeNull();
    expect(routeForQuery('a'.repeat(89))).toBeNull();
    expect(routeForQuery('0OIl'.repeat(10))).toBeNull();
  });
});

describe('logKind', () => {
  it('reconhece as mensagens do runtime', () => {
    expect(logKind(`Program ${ADDRESS_A} invoke [1]`)).toBe('invoke');
    expect(logKind(`Program ${ADDRESS_A} success`)).toBe('success');
    expect(logKind(`Program ${ADDRESS_A} failed: custom program error: 0x1`)).toBe('failed');
    expect(logKind('Program log: AnchorError occurred.')).toBe('failed');
    expect(logKind('Program log: Error: insufficient funds')).toBe('failed');
  });

  it('não marca como falha um log que só cita "error" ou "failed"', () => {
    expect(logKind('Program log: Instruction: InitializeErrorCounter')).toBe('log');
    expect(logKind('Program log: failed_orders: 0')).toBe('log');
    expect(logKind('Program log: failed')).toBe('log');
  });
});

describe('API', () => {
  it('explica o 429 mesmo quando a resposta é texto puro', () => {
    const error = new HttpErrorResponse({ status: 429, error: 'Too many requests' });

    expect(apiErrorMessage(error)).toContain('Muitas requisições');
  });

  it('codifica os parâmetros no caminho', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    TestBed.inject(SolanaApi).account('a/../b?c', 'devnet').subscribe();

    TestBed.inject(HttpTestingController).expectOne((request) =>
      request.url.endsWith('/api/accounts/a%2F..%2Fb%3Fc'),
    );
  });
});
