/**
 * Gera as imagens de docs/ com os dados falsos (`npm run capturas`). Diferente dos testes, aqui as
 * fontes do Google são carregadas; sem internet o teste falha em vez de gravar com a fonte errada.
 */
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { historySignature, WALLET } from '../server/fixtures.js';
import { SCREENS } from '../tests/pages.js';
import { settle } from '../tests/support.js';

const DESKTOP = { width: 1440, height: 900 };

test.use({ viewport: DESKTOP, contextOptions: { reducedMotion: 'reduce' } });

const open = (name: string, page: Page) =>
  SCREENS.find((screen) => screen.name === name)!.open(page);

async function shoot(page: Page, file: string, fullPage = false): Promise<void> {
  const fonts = await page.evaluate(async () => {
    await Promise.all([
      document.fonts.load('600 16px "Instrument Sans"'),
      document.fonts.load('400 16px "JetBrains Mono"'),
    ]);
    await document.fonts.ready;
    return [...document.fonts]
      .filter((font) => font.status === 'loaded')
      .map((font) => font.family.replaceAll('"', ''));
  });
  expect(fonts).toEqual(expect.arrayContaining(['Instrument Sans', 'JetBrains Mono']));
  await settle(page);
  await page.screenshot({
    path: fileURLToPath(new URL(`../../docs/${file}`, import.meta.url)),
    fullPage,
  });
}

test('home escura', async ({ page }) => {
  await open('home', page);
  await shoot(page, 'home.png');
});

test.describe('tema claro', () => {
  test.use({ colorScheme: 'light' });

  test('home clara', async ({ page }) => {
    await open('home', page);
    await shoot(page, 'home-light.png');
  });
});

test('conta', async ({ page }) => {
  await open('conta', page);
  await shoot(page, 'conta.png', true);
});

test('transação', async ({ page }) => {
  await page.goto(`/tx/${historySignature('devnet', WALLET, 2)}`);
  await expect(page.getByText('Confirmada', { exact: true })).toBeVisible();
  await shoot(page, 'transacao.png', true);
});

test.describe('celular', () => {
  test.use({
    viewport: { width: 360, height: 780 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });

  test('conta no celular', async ({ page }) => {
    await open('conta', page);
    await shoot(page, 'mobile.png');
  });
});
