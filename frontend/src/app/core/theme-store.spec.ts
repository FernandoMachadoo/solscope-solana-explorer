import { TestBed } from '@angular/core/testing';
import { THEME_KEY, ThemeStore } from './theme-store';

describe('ThemeStore', () => {
  let systemChanged: (light: boolean) => void;
  const removeListener = vi.fn();
  const applied = () => document.documentElement.dataset['theme'];

  function create(systemIsLight: boolean): ThemeStore {
    vi.stubGlobal('matchMedia', () => ({
      matches: systemIsLight,
      addEventListener: (_type: string, listener: (event: { matches: boolean }) => void) => {
        systemChanged = (light) => listener({ matches: light });
      },
      removeEventListener: removeListener,
    }));
    const store = TestBed.inject(ThemeStore);
    TestBed.tick();
    return store;
  }

  beforeEach(() => {
    localStorage.clear();
    removeListener.mockClear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('sem escolha salva, acompanha a mudança do sistema', () => {
    const theme = create(false);
    expect(theme.current()).toBe('dark');

    systemChanged(true);
    TestBed.tick();

    expect(theme.current()).toBe('light');
    expect(applied()).toBe('light');
  });

  it('a escolha salva vale mais que o sistema', () => {
    localStorage.setItem(THEME_KEY, 'dark');
    const theme = create(true);

    systemChanged(true);
    TestBed.tick();

    expect(theme.current()).toBe('dark');
    expect(applied()).toBe('dark');
  });

  it('ignora um valor salvo desconhecido', () => {
    localStorage.setItem(THEME_KEY, 'roxo');

    expect(create(true).current()).toBe('light');
  });

  it('atualiza a cor da barra do navegador', () => {
    const meta = document.head.appendChild(document.createElement('meta'));
    meta.name = 'theme-color';
    const theme = create(false);
    expect(meta.content).toBe('#06070b');

    theme.toggle();

    expect(meta.content).toBe('#f6f8fb');
    meta.remove();
  });

  it('continua funcionando com o armazenamento bloqueado', () => {
    const blocked = () => {
      throw new Error('bloqueado');
    };
    vi.spyOn(localStorage, 'getItem').mockImplementation(blocked);
    vi.spyOn(localStorage, 'setItem').mockImplementation(blocked);
    const theme = create(false);

    theme.toggle();

    expect(theme.current()).toBe('light');
    expect(applied()).toBe('light');
  });

  it('deixa de ouvir o sistema ao ser destruído', () => {
    create(false);

    TestBed.resetTestingModule();

    expect(removeListener).toHaveBeenCalledWith('change', expect.any(Function));
  });
});
