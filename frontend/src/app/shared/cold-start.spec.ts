import { TestBed } from '@angular/core/testing';
import { ApiWake, WAKE_ESTIMATE_S } from '../core/api-wake';
import { ColdStart } from './cold-start';

describe('ColdStart', () => {
  function render() {
    const fixture = TestBed.createComponent(ColdStart);
    TestBed.tick();
    const element = fixture.nativeElement as HTMLElement;
    const wait = (seconds: number | null) => {
      TestBed.inject(ApiWake).waitingSeconds.set(seconds);
      TestBed.tick();
    };
    return { element, wait };
  }

  it('mantém a região viva vazia sem espera', () => {
    const { element } = render();

    expect(element.querySelector('[role="status"]')?.textContent?.trim()).toBe('');
    expect(element.querySelector('progress')).toBeNull();
  });

  it('mostra o progresso estimado, sem chegar ao fim antes da resposta', () => {
    const { element, wait } = render();
    const progress = () => element.querySelector('progress')!;

    wait(WAKE_ESTIMATE_S / 2);
    expect(element.textContent).toContain('acordando');
    expect(progress().value).toBe(50);
    expect(element.querySelector('.overdue')).toBeNull();

    wait(WAKE_ESTIMATE_S + 1);
    expect(progress().value).toBe(95);
    expect(element.querySelector('.overdue')?.textContent).toContain('demorando');

    wait(null);
    expect(element.querySelector('progress')).toBeNull();
  });
});
