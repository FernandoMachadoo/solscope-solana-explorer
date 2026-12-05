import { historySignature, WALLET } from '../server/fixtures.js';
import { card, expect, historyRows, test } from './support.js';

const network = 'Rede';

test('?cluster= do link escolhe a rede e os links internos o preservam', async ({ page }) => {
  await page.goto(`/conta/${WALLET}?cluster=mainnet-beta`);

  await expect(page.getByText('Conta · Mainnet')).toBeVisible();
  await expect(card(page, 'Saldo')).toContainText('2.417,5083 SOL');
  await expect(
    page.getByRole('group', { name: network }).getByRole('button', { name: 'Mainnet' }),
  ).toHaveAttribute('aria-pressed', 'true');

  await historyRows(page).first().getByRole('link').click();
  await expect(page).toHaveURL(
    `/tx/${historySignature('mainnet-beta', WALLET, 0)}?cluster=mainnet-beta`,
  );
  await expect(page.getByText('Confirmada', { exact: true })).toBeVisible();
});

test('trocar de rede atualiza URL e dados, e a escolha fica salva', async ({ page }) => {
  await page.goto(`/conta/${WALLET}`);
  await expect(card(page, 'Saldo')).toContainText('148,2359 SOL');

  await page.getByRole('group', { name: network }).getByRole('button', { name: 'Mainnet' }).click();
  await expect(page).toHaveURL(`/conta/${WALLET}?cluster=mainnet-beta`);
  await expect(card(page, 'Saldo')).toContainText('2.417,5083 SOL');

  await page.goto('/');
  await expect(page).toHaveURL('/?cluster=mainnet-beta');
  await expect(page.getByText('Mainnet ao vivo')).toBeVisible();
});

test('abrir um link de outra rede não sobrescreve a preferência', async ({ page }) => {
  await page.goto('/?cluster=mainnet-beta');
  await expect(page.getByText('Mainnet ao vivo')).toBeVisible();

  await page.goto('/');
  await expect(page).toHaveURL('/?cluster=devnet');
});

test('cluster inválido é corrigido na URL', async ({ page }) => {
  await page.goto('/?cluster=testnet');

  await expect(page).toHaveURL('/?cluster=devnet');
  await expect(page.getByText('Devnet ao vivo')).toBeVisible();
});
