import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { stubBrowserApis } from '../../testing/browser';
import { networkStats, page, signatureOf } from '../../testing/fixtures';
import { ACTIVE_ACCOUNTS } from '../core/examples';
import { THEME_KEY, ThemeStore } from '../core/theme-store';
import { DemoTransaction } from './demo-transaction';
import { SearchDialog } from './search-dialog';
import { TpsChart } from './tps-chart';

describe('experiência', () => {
  beforeEach(() => {
    localStorage.clear();
    stubBrowserApis();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
  });

  afterEach(() => vi.unstubAllGlobals());

  it('o tema segue o sistema até o usuário escolher', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const theme = TestBed.inject(ThemeStore);
    TestBed.tick();
    expect(document.documentElement.dataset['theme']).toBe('light');
    expect(localStorage.getItem(THEME_KEY)).toBeNull();

    theme.toggle();

    expect(document.documentElement.dataset['theme']).toBe('dark');
    expect(localStorage.getItem(THEME_KEY)).toBe('dark');
  });

  it('a transação de exemplo recorre à segunda conta e abre o detalhe', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(DemoTransaction);
    const http = TestBed.inject(HttpTestingController);
    TestBed.tick();
    (fixture.nativeElement as HTMLElement).querySelector('button')?.click();
    const historyOf = (address: string) =>
      http.expectOne((request) => request.url.endsWith(`/${address}/transactions`));

    historyOf(ACTIVE_ACCOUNTS[0]).flush(page([]));
    historyOf(ACTIVE_ACCOUNTS[1]).flush(page([signatureOf('a')]));

    expect(navigate).toHaveBeenCalledWith(['/tx', signatureOf('a')]);
  });

  it('a transação de exemplo mostra o erro com nova tentativa', () => {
    const fixture = TestBed.createComponent(DemoTransaction);
    const http = TestBed.inject(HttpTestingController);
    const element = fixture.nativeElement as HTMLElement;
    TestBed.tick();
    element.querySelector('button')?.click();

    for (let index = 0; index < ACTIVE_ACCOUNTS.length; index++) {
      http.expectOne(() => true).error(new ProgressEvent('x'));
    }
    TestBed.tick();

    expect(element.querySelector('[role="alert"]')?.textContent).toContain('API');
    expect(element.querySelector('button')?.textContent).toContain('Tentar novamente');
  });

  it('o diálogo de busca prende o foco e o devolve ao fechar', async () => {
    const opener = document.body.appendChild(document.createElement('button'));
    opener.focus();
    const fixture = TestBed.createComponent(SearchDialog);
    const element = fixture.nativeElement as HTMLElement;
    document.body.appendChild(element);
    await fixture.whenStable();
    const controls = [...element.querySelectorAll<HTMLElement>('input, button')];
    expect(document.activeElement).toBe(controls[0]);
    const tab = (shiftKey: boolean) =>
      document.activeElement?.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Tab', shiftKey, bubbles: true, cancelable: true }),
      );

    tab(true);
    expect(document.activeElement).toBe(controls.at(-1));
    tab(false);
    expect(document.activeElement).toBe(controls[0]);

    fixture.destroy();
    await new Promise((resolve) => setTimeout(resolve));
    expect(document.activeElement).toBe(opener);
    opener.remove();
  });

  it('o gráfico de TPS pode ser percorrido pelo teclado', async () => {
    const fixture = TestBed.createComponent(TpsChart);
    fixture.componentRef.setInput('series', networkStats().series);
    await fixture.whenStable();
    const slider = (fixture.nativeElement as HTMLElement).querySelector('[role="slider"]')!;
    expect(slider.getAttribute('tabindex')).toBe('0');
    expect(slider.getAttribute('aria-valuetext')).toContain('agora');

    slider.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    await fixture.whenStable();

    expect(slider.getAttribute('aria-valuenow')).toBe('1');
    expect(slider.getAttribute('aria-valuetext')).toContain('há 1 min');
  });
});
