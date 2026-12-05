import AxeBuilder from '@axe-core/playwright';
import { test as base, expect } from '@playwright/test';
import type { Page } from '@playwright/test';

export const API = 'http://localhost:3101';

/**
 * Todo teste roda sem internet (pedidos externos, como as fontes, são abortados) e falha se a
 * página lançar um erro não tratado.
 */
export const test = base.extend<{ guard: void }>({
  guard: [
    async ({ context }, use) => {
      const errors: string[] = [];
      await context.route(
        (url) => url.hostname !== 'localhost',
        (route) => route.abort(),
      );
      context.on('weberror', (error) => errors.push(error.error().message));
      await use();
      expect(errors, 'erros não tratados na página').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

/** Espera as animações finitas terminarem, para não medir elementos no meio de um fade. */
export async function settle(page: Page): Promise<void> {
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .filter((animation) => animation.effect?.getComputedTiming().iterations !== Infinity)
      .every((animation) => animation.playState === 'finished'),
  );
}

export async function expectNoSeriousViolations(page: Page): Promise<void> {
  await settle(page);
  const { violations } = await new AxeBuilder({ page }).analyze();
  const serious = violations
    .filter((violation) => violation.impact === 'serious' || violation.impact === 'critical')
    .map((violation) => ({
      id: violation.id,
      targets: violation.nodes.map((node) => node.target.join(' ')),
    }));
  expect(serious).toEqual([]);
}

export async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  await settle(page);
  const { content, viewport } = await page.evaluate(() => ({
    content: document.documentElement.scrollWidth,
    viewport: document.documentElement.clientWidth,
  }));
  expect(content, 'a página rola na horizontal').toBeLessThanOrEqual(viewport);
}

export const heading = (page: Page, name: string | RegExp) =>
  page.getByRole('heading', { level: 1, name });

export const historyRows = (page: Page) =>
  page.getByRole('region', { name: 'Tabela de transações' }).locator('tbody tr');

/** Cartão do resumo da conta ou da transação, localizado pelo rótulo. */
export const card = (page: Page, label: string) =>
  page.locator('.panel').filter({ has: page.getByText(label, { exact: true }) });
