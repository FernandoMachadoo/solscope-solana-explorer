import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { page, signatureOf, transaction } from '../../testing/fixtures';
import { ClusterStore } from '../core/cluster-store';
import { ACTIVE_ACCOUNTS } from '../core/examples';
import { DemoTransaction } from './demo-transaction';

describe('DemoTransaction', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  function render() {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(DemoTransaction);
    TestBed.tick();
    const element = fixture.nativeElement as HTMLElement;
    const button = element.querySelector('button')!;
    const click = () => {
      button.click();
      TestBed.tick();
    };
    return { element, button, click, navigate };
  }

  const history = () => http.expectOne((request) => request.url.endsWith('/transactions'));
  const failed = (signature: string) => ({ ...transaction(signature), success: false });

  it('prefere uma transação bem-sucedida e bloqueia o botão durante a busca', () => {
    const { button, click, navigate } = render();
    click();
    expect(button.getAttribute('aria-disabled')).toBe('true');
    const request = history();
    expect(request.request.params.get('limit')).toBe('3');

    request.flush({
      items: [failed(signatureOf('a')), transaction(signatureOf('b'))],
      nextBefore: null,
    });
    TestBed.tick();

    expect(navigate).toHaveBeenCalledWith(['/tx', signatureOf('b')]);
    expect(button.hasAttribute('aria-disabled')).toBe(false);
  });

  it('abre uma transação com falha quando não há outra', () => {
    const { click, navigate } = render();
    click();

    history().flush({ items: [failed(signatureOf('a'))], nextBefore: null });

    expect(navigate).toHaveBeenCalledWith(['/tx', signatureOf('a')]);
  });

  it('avisa quando nenhuma conta tem transações', () => {
    const { element, click, navigate } = render();
    click();

    ACTIVE_ACCOUNTS.forEach(() => history().flush(page([])));
    TestBed.tick();

    expect(element.querySelector('[role="alert"]')?.textContent).toContain(
      'Nenhuma transação recente',
    );
    expect(navigate).not.toHaveBeenCalled();
  });

  it('trocar de rede cancela a busca e libera o botão', () => {
    const { button, click, navigate } = render();
    click();
    const first = history();

    TestBed.inject(ClusterStore).select('mainnet-beta');
    TestBed.tick();

    expect(first.cancelled).toBe(true);
    expect(button.hasAttribute('aria-disabled')).toBe(false);
    navigate.mockClear();
    click();
    expect(history().request.params.get('cluster')).toBe('mainnet-beta');
    expect(navigate).not.toHaveBeenCalled();
  });
});
