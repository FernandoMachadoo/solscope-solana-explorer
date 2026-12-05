import { TestBed } from '@angular/core/testing';
import { CopyButton } from './copy-button';

describe('CopyButton', () => {
  afterEach(() => vi.unstubAllGlobals());

  async function clickWith(writeText: () => Promise<void>) {
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    const fixture = TestBed.createComponent(CopyButton);
    fixture.componentRef.setInput('value', 'abc');
    await fixture.whenStable();
    const button = (fixture.nativeElement as HTMLElement).querySelector('button')!;
    button.click();
    await fixture.whenStable();
    return button;
  }

  it('confirma a cópia', async () => {
    const button = await clickWith(() => Promise.resolve());

    expect(button.textContent).toContain('Copiado');
  });

  it('avisa quando o navegador nega a área de transferência', async () => {
    const button = await clickWith(() => Promise.reject(new Error('negado')));

    expect(button.textContent).toContain('Falha ao copiar');
  });
});
