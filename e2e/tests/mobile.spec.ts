import { WALLET } from '../server/fixtures.js';
import { SCREENS } from './pages.js';
import { expect, expectNoHorizontalOverflow, historyRows, test } from './support.js';

test.use({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true });

for (const screen of SCREENS) {
  test(`360px: ${screen.name} sem rolagem horizontal`, async ({ page }) => {
    await screen.open(page);
    await expectNoHorizontalOverflow(page);
  });
}

test('360px: jornada por toque da home até a transação', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Buscar endereço ou transação/ }).tap();
  const field = page.getByRole('dialog').getByRole('textbox');
  await field.fill(WALLET);
  await field.press('Enter');

  await expect(historyRows(page)).toHaveCount(10);
  await expectNoHorizontalOverflow(page);
  // Nem a tabela rola de lado: "Variação" está sempre à vista
  const hidden = await page
    .getByRole('region', { name: 'Tabela de transações' })
    .evaluate((element) => element.scrollWidth - element.clientWidth);
  expect(hidden).toBeLessThanOrEqual(0);
  await historyRows(page).first().getByRole('link').tap();
  await expect(page.getByText('Confirmada', { exact: true })).toBeVisible();
  await expectNoHorizontalOverflow(page);

  for (const name of ['Devnet', 'Mainnet', 'Usar tema claro']) {
    await expect(page.getByRole('button', { name })).toBeInViewport();
  }
});
