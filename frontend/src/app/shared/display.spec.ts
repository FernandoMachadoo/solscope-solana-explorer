import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ADDRESS_A, ADDRESS_B } from '../../testing/fixtures';
import { CountUpDirective } from './count-up.directive';
import { Identicon } from './identicon';
import { ShortenPipe } from './shorten.pipe';
import { SolPipe } from './sol.pipe';

@Component({
  imports: [CountUpDirective],
  template: `<strong [appCountUp]="value()"></strong>`,
})
class Counter {
  readonly value = signal(1500);
}

describe('ShortenPipe', () => {
  const pipe = new ShortenPipe();

  it('mantém o começo e o fim de um identificador longo', () => {
    expect(pipe.transform('abcdefghijklmnop')).toBe('abcdef…klmnop');
    expect(pipe.transform('abcdefghij', 2)).toBe('ab…ij');
  });

  it('não encurta o que já cabe', () => {
    expect(pipe.transform('abcde', 2)).toBe('abcde');
    expect(pipe.transform('')).toBe('');
  });
});

describe('SolPipe', () => {
  const pipe = new SolPipe();

  it('formata em pt-BR com até nove casas', () => {
    expect(pipe.transform(1234.5)).toBe('1.234,5 SOL');
    expect(pipe.transform(0.000000001)).toBe('0,000000001 SOL');
  });

  it('mostra o sinal de entrada só quando pedido', () => {
    expect(pipe.transform(2, true)).toBe('+2 SOL');
    expect(pipe.transform(-2, true)).toBe('-2 SOL');
    expect(pipe.transform(0, true)).toBe('0 SOL');
    expect(pipe.transform(2)).toBe('2 SOL');
  });
});

describe('Identicon', () => {
  function draw(value: string): string {
    const fixture = TestBed.createComponent(Identicon);
    fixture.componentRef.setInput('value', value);
    TestBed.tick();
    return (fixture.nativeElement as HTMLElement).innerHTML;
  }

  it('desenha sempre igual a mesma conta e diferente outra conta', () => {
    expect(draw(ADDRESS_A)).toBe(draw(ADDRESS_A));
    expect(draw(ADDRESS_A)).not.toBe(draw(ADDRESS_B));
  });
});

describe('CountUpDirective', () => {
  const textOf = (element: unknown) => (element as HTMLElement).textContent;

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('com movimento reduzido, escreve o valor final de imediato', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const fixture = TestBed.createComponent(Counter);

    TestBed.tick();

    expect(textOf(fixture.nativeElement)).toBe('1.500');
  });

  it('anima até o valor e depois do valor anterior ao novo', () => {
    vi.useFakeTimers();
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    const fixture = TestBed.createComponent(Counter);
    TestBed.tick();

    vi.advanceTimersByTime(2000);
    expect(textOf(fixture.nativeElement)).toBe('1.500');

    fixture.componentInstance.value.set(3000);
    TestBed.tick();
    vi.advanceTimersByTime(100);
    const midway = Number(textOf(fixture.nativeElement)?.replace('.', ''));
    expect(midway).toBeGreaterThan(1500);
    expect(midway).toBeLessThan(3000);
    vi.advanceTimersByTime(2000);
    expect(textOf(fixture.nativeElement)).toBe('3.000');
  });
});
