import type { Page } from '@playwright/test';
import { historySignature, WALLET } from '../server/fixtures.js';
import { API, expect, expectNoHorizontalOverflow, heading, historyRows, test } from './support.js';

test('a troca de rota leva o foco ao título da nova tela', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Devnet ao vivo')).toBeVisible();
  // A primeira carga não move o foco
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);

  await page.getByRole('link', { name: 'Programa de tokens' }).press('Enter');
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();

  await expect(historyRows(page)).toHaveCount(10);
  await historyRows(page).first().getByRole('link').press('Enter');
  await expect(heading(page, 'Transação')).toBeFocused();

  // Trocar de rede não muda de tela: o foco fica no botão
  const devnet = page.getByRole('group', { name: 'Rede' }).getByRole('button', { name: 'Mainnet' });
  await devnet.press('Enter');
  await expect(page).toHaveURL(/cluster=mainnet-beta/);
  await expect(devnet).toBeFocused();

  await page.keyboard.press('Control+k');
  const field = page.getByRole('dialog').getByRole('textbox');
  await field.fill(WALLET);
  await field.press('Enter');
  await expect(heading(page, WALLET)).toBeFocused();

  await page.getByRole('link', { name: 'SolScope, início' }).press('Enter');
  await expect(heading(page, /A rede Solana/)).toBeFocused();
});

test('"carregar mais" esgotado e "tentar novamente" não perdem o foco', async ({ page }) => {
  await page.goto(`/conta/${WALLET}`);
  await expect(historyRows(page)).toHaveCount(10);
  const more = page.getByRole('button', { name: 'Carregar mais' });

  await more.press('Enter');
  await expect(historyRows(page)).toHaveCount(20);
  await expect(more).toBeFocused();
  await more.press('Enter');
  await expect(historyRows(page)).toHaveCount(24);
  await expect(historyRows(page).nth(20).getByRole('link')).toBeFocused();

  const outage = (url: URL) => url.origin === API;
  await page.route(outage, (route) => route.abort('connectionrefused'));
  await page.goto(`/tx/${historySignature('devnet', WALLET, 0)}`);
  const retry = page.getByRole('button', { name: 'Tentar novamente' });
  await expect(retry).toBeVisible();
  await page.unroute(outage);
  await retry.press('Enter');
  await expect(heading(page, 'Transação')).toBeFocused();
});

test('o botão de pausa para o movimento e a atualização, e a escolha persiste', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Devnet ao vivo')).toBeVisible();
  const pause = page.getByRole('button', { name: 'Pausar animações' });
  await expect(pause).toHaveAttribute('aria-pressed', 'false');

  await pause.click();
  await expect(pause).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('Devnet · atualização pausada')).toBeVisible();

  let requests = 0;
  page.on('request', (request) => {
    if (request.url().startsWith(`${API}/api/network`)) requests++;
  });
  const snapshot = () =>
    page.evaluate(() => ({
      globe: document.querySelector('canvas')!.toDataURL(),
      text: document.querySelector('main')!.innerText,
      slot: document.querySelector('.topbar .live')?.textContent,
    }));
  await page.waitForTimeout(1_500);
  const before = await snapshot();
  // Mais que um intervalo de consulta (8 s)
  await page.waitForTimeout(9_000);

  expect(await snapshot()).toEqual(before);
  expect(requests).toBe(0);
  const moving = await page.evaluate(
    () => document.getAnimations().filter((animation) => animation.playState === 'running').length,
  );
  expect(moving).toBe(0);

  await page.reload();
  await expect(pause).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'paused');

  await pause.click();
  await expect(page.getByText('Devnet ao vivo')).toBeVisible();
  const frame = (await snapshot()).globe;
  await expect.poll(async () => (await snapshot()).globe).not.toBe(frame);
});

/** Percorre a página de trás para a frente e lista o que recebeu foco escondido sob a barra. */
async function coveredOnShiftTab(page: Page): Promise<string[]> {
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.locator('.footer').click();
  const covered: string[] = [];
  let visited = 0;
  for (let step = 0; step < 60; step++) {
    await page.keyboard.press('Shift+Tab');
    const state = await page.evaluate(() => {
      const element = document.activeElement!;
      if (!element.closest('main')) return null;
      const bar = document.querySelector('.topbar')!.getBoundingClientRect();
      const box = element.getBoundingClientRect();
      const limit = Math.max(bar.bottom, 0);
      // Um alvo maior que a área livre só não pode ficar inteiro atrás da barra
      const fits = box.height <= window.innerHeight - limit;
      const hidden = fits ? box.top < limit - 1 : box.bottom <= limit;
      return {
        hidden,
        name: `${element.tagName} ${element.textContent?.trim().slice(0, 30)} ${box.top}/${limit}`,
      };
    });
    if (!state) break;
    visited++;
    if (state.hidden) covered.push(state.name);
  }
  expect(visited).toBeGreaterThan(10);
  return covered;
}

for (const viewport of [
  { width: 360, height: 740 },
  { width: 640, height: 400 },
]) {
  test.describe(`${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport, contextOptions: { reducedMotion: 'reduce' } });

    test('o foco não fica coberto pela barra fixa', async ({ page }) => {
      await page.goto(`/conta/${WALLET}`);
      await expect(historyRows(page)).toHaveCount(10);

      expect(await coveredOnShiftTab(page)).toEqual([]);
    });
  });
}

test.describe('320px', () => {
  test.use({ viewport: { width: 320, height: 640 } });

  test('a conta não rola na horizontal', async ({ page }) => {
    await page.goto(`/conta/${WALLET}`);
    await expect(historyRows(page)).toHaveCount(10);
    await expectNoHorizontalOverflow(page);
    // A tabela cabe inteira: "Variação" não depende de rolagem lateral
    const hidden = await page
      .getByRole('region', { name: 'Tabela de transações' })
      .evaluate((element) => element.scrollWidth - element.clientWidth);
    expect(hidden).toBeLessThanOrEqual(0);
  });
});

test('com a API fora, o alerta não muda entre as consultas', async ({ page }) => {
  const outage = (url: URL) => url.origin === API;
  await page.route(outage, (route) => route.abort('connectionrefused'));
  await page.goto('/');
  const alert = page.getByRole('alert').filter({ hasText: 'Não foi possível falar com a API' });
  await expect(alert).toBeVisible();

  await alert.evaluate((element) => {
    const target = window as unknown as { mutations: number };
    target.mutations = 0;
    new MutationObserver((records) => (target.mutations += records.length)).observe(element, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
    });
  });
  for (let poll = 0; poll < 2; poll++) {
    await page.waitForEvent('requestfailed', (request) => request.url().includes('/api/network'));
  }

  expect(await page.evaluate(() => (window as unknown as { mutations: number }).mutations)).toBe(0);
});
