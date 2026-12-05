import { TestBed } from '@angular/core/testing';
import { stubBrowserApis } from '../../testing/browser';
import { MotionStore } from '../core/motion-store';
import { ThemeStore } from '../core/theme-store';
import { Globe } from './globe';

/** Contexto 2D que só registra as chamadas: o jsdom não desenha. */
function fakeContext() {
  const gradient = { addColorStop: vi.fn() };
  return {
    setTransform: vi.fn(),
    clearRect: vi.fn(),
    createRadialGradient: vi.fn(() => gradient),
    beginPath: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    fillRect: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: vi.fn(),
  };
}

describe('Globe', () => {
  let context: ReturnType<typeof fakeContext>;

  function render(reducedMotion: boolean) {
    stubBrowserApis();
    vi.stubGlobal('matchMedia', () => ({ matches: reducedMotion }));
    context = fakeContext();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      context as unknown as CanvasRenderingContext2D,
    );
    const fixture = TestBed.createComponent(Globe);
    fixture.componentRef.setInput('tps', 3000);
    TestBed.tick();
    return fixture;
  }

  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('com movimento reduzido, desenha parado e redesenha ao trocar o tema', () => {
    render(true);
    expect(context.stroke).toHaveBeenCalled();
    context.clearRect.mockClear();

    vi.advanceTimersByTime(500);
    expect(context.clearRect).not.toHaveBeenCalled();

    TestBed.inject(ThemeStore).toggle();
    TestBed.tick();
    expect(context.clearRect).toHaveBeenCalled();
  });

  it('para com a pausa da página e volta a animar', () => {
    render(false);
    const motion = TestBed.inject(MotionStore);
    motion.toggle();
    TestBed.tick();
    context.clearRect.mockClear();

    vi.advanceTimersByTime(500);
    expect(context.clearRect).not.toHaveBeenCalled();

    motion.toggle();
    TestBed.tick();
    vi.advanceTimersByTime(500);
    expect(context.clearRect).toHaveBeenCalled();
  });

  it('anima a cada quadro e para ao ser destruído', () => {
    const fixture = render(false);
    context.clearRect.mockClear();

    vi.advanceTimersByTime(1000);
    expect(context.clearRect.mock.calls.length).toBeGreaterThan(10);

    fixture.destroy();
    context.clearRect.mockClear();
    vi.advanceTimersByTime(1000);
    expect(context.clearRect).not.toHaveBeenCalled();
  });
});
