import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { TimeoutError } from 'rxjs';
import { environment } from '../../environments/environment';
import { ADDRESS_A, signatureOf } from '../../testing/fixtures';
import { apiErrorMessage, SolanaApi } from './solana-api';

const UNREACHABLE = 'Não foi possível falar com a API';
const GENERIC = 'Algo deu errado ao consultar a rede.';

describe('apiErrorMessage', () => {
  it('trata tempo esgotado e falta de conexão como API inacessível', () => {
    expect(apiErrorMessage(new TimeoutError())).toContain(UNREACHABLE);
    expect(apiErrorMessage(new HttpErrorResponse({ status: 0 }))).toContain(UNREACHABLE);
  });

  it('repassa a mensagem enviada pela API', () => {
    const error = new HttpErrorResponse({ status: 404, error: { message: 'Não encontrada.' } });

    expect(apiErrorMessage(error)).toBe('Não encontrada.');
  });

  it.each([
    ['sem corpo', new HttpErrorResponse({ status: 500 })],
    ['com HTML', new HttpErrorResponse({ status: 502, error: '<html></html>' })],
    ['com mensagem que não é texto', new HttpErrorResponse({ status: 400, error: { message: 1 } })],
    ['fora do HTTP', new Error('detalhe interno')],
    ['indefinido', undefined],
  ])('usa a mensagem genérica para um erro %s', (_name, error) => {
    expect(apiErrorMessage(error)).toBe(GENERIC);
  });
});

describe('SolanaApi', () => {
  let api: SolanaApi;
  let http: HttpTestingController;
  const base = `${environment.apiUrl}/api`;
  const sent = () => http.expectOne(() => true).request;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(SolanaApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('consulta a rede, a conta e a transação na rede pedida', () => {
    api.network('devnet').subscribe();
    expect(sent().urlWithParams).toBe(`${base}/network?cluster=devnet`);

    api.account(ADDRESS_A, 'mainnet-beta').subscribe();
    expect(sent().urlWithParams).toBe(`${base}/accounts/${ADDRESS_A}?cluster=mainnet-beta`);

    api.transaction(signatureOf('a'), 'devnet').subscribe();
    expect(sent().urlWithParams).toBe(`${base}/transactions/${signatureOf('a')}?cluster=devnet`);
  });

  it('só envia os parâmetros de paginação informados', () => {
    api.history(ADDRESS_A, 'devnet').subscribe();
    expect(sent().params.keys()).toEqual(['cluster']);

    api.history(ADDRESS_A, 'devnet', signatureOf('a'), 3).subscribe();
    const request = sent();
    expect(request.url).toBe(`${base}/accounts/${ADDRESS_A}/transactions`);
    expect(request.params.get('before')).toBe(signatureOf('a'));
    expect(request.params.get('limit')).toBe('3');
  });
});
