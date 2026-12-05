import { TestBed } from '@angular/core/testing';
import { stubBrowserApis } from '../../testing/browser';
import { networkStats } from '../../testing/fixtures';
import { TpsPoint } from '../core/models';
import { TpsChart } from './tps-chart';

describe('TpsChart', () => {
  beforeEach(() => {
    stubBrowserApis();
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(600);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  async function render(series: TpsPoint[]) {
    const fixture = TestBed.createComponent(TpsChart);
    fixture.componentRef.setInput('series', series);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const slider = element.querySelector('[role="slider"]')!;
    const fire = async (event: Event) => {
      slider.dispatchEvent(event);
      await fixture.whenStable();
    };
    const press = (key: string) => fire(new KeyboardEvent('keydown', { key, cancelable: true }));
    const tooltip = () => element.querySelector('.tooltip')?.textContent;
    return { element, slider, fire, press, tooltip };
  }

  it('desenha a linha e mostra a amostra sob o ponteiro', async () => {
    const { element, fire, tooltip } = await render(networkStats().series);
    expect(element.querySelector('path.line')?.getAttribute('d')).toMatch(/^M.* L/);

    await fire(new MouseEvent('pointermove', { clientX: 0 }));
    expect(tooltip()).toContain('1.900 TPS');
    await fire(new MouseEvent('pointermove', { clientX: 5000 }));
    expect(tooltip()).toContain('2.000 TPS');

    await fire(new Event('pointerleave'));
    expect(tooltip()).toBeUndefined();
  });

  it('Home, End e as setas respeitam os limites; outras teclas não fazem nada', async () => {
    const { slider, press, fire, tooltip } = await render(networkStats().series);
    const position = () => slider.getAttribute('aria-valuenow');

    await press('a');
    expect(tooltip()).toBeUndefined();
    await press('Home');
    await press('ArrowDown');
    expect(position()).toBe('1');
    await press('End');
    await press('ArrowUp');
    await press('ArrowRight');
    expect(position()).toBe('2');

    await fire(new Event('blur'));
    expect(tooltip()).toBeUndefined();
    await fire(new Event('focus'));
    expect(tooltip()).toContain('2.000 TPS');
  });

  it('não desenha sem amostras suficientes', async () => {
    const { element, slider } = await render([]);

    expect(element.querySelector('svg')).toBeNull();
    expect(slider.getAttribute('aria-valuetext')).toBe('Sem amostras');
  });
});
