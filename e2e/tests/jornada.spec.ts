import { historySignature, PROGRAMS, signatureOf, WALLET } from '../server/fixtures.js';
import { card, expect, heading, historyRows, test } from './support.js';

test('home mostra a rede ao vivo', async ({ page }) => {
  await page.goto('/');

  await expect(page).toHaveURL(/\?cluster=devnet$/);
  await expect(page).toHaveTitle('SolScope · Explorador da rede Solana');
  await expect(heading(page, /A rede Solana/)).toBeVisible();
  await expect(page.getByText('Devnet ao vivo')).toBeVisible();
  await expect(card(page, 'Transações por segundo').first()).toContainText('164');
  await expect(card(page, 'Altura do bloco')).toContainText('379.204.551');
});

test('exemplo -> conta -> transação -> conta da contraparte', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Programa de tokens' }).click();

  await expect(page).toHaveURL(`/conta/${PROGRAMS.token}?cluster=devnet`);
  await expect(heading(page, PROGRAMS.token)).toBeVisible();
  await expect(page.getByText('Programa · Devnet')).toBeVisible();
  await expect(historyRows(page)).toHaveCount(10);

  await historyRows(page).first().getByRole('link').click();

  const signature = historySignature('devnet', PROGRAMS.token, 0);
  await expect(page).toHaveURL(`/tx/${signature}?cluster=devnet`);
  await expect(page.getByText('Confirmada', { exact: true })).toBeVisible();
  await expect(card(page, 'Taxa')).toContainText('0,000005 SOL');
  await expect(page.getByRole('heading', { name: 'Logs do programa' })).toBeVisible();

  // Quem recebeu é a própria conta de onde se veio
  await page.getByRole('link', { name: /\+12,5 SOL/ }).click();
  await expect(page).toHaveURL(`/conta/${PROGRAMS.token}?cluster=devnet`);
});

test('busca pelo formulário: conta com saldo, tokens e histórico variado', async ({ page }) => {
  await page.goto('/');
  const field = page.getByRole('searchbox', { name: 'Endereço ou assinatura de transação' });
  await field.fill(`  ${WALLET}  `);
  await field.press('Enter');

  await expect(page).toHaveURL(`/conta/${WALLET}?cluster=devnet`);
  await expect(page.getByText('Conta · Devnet')).toBeVisible();
  await expect(card(page, 'Saldo')).toContainText('148,2359 SOL');
  await expect(card(page, 'Tokens').locator('strong')).toHaveText(/^\s*6\s*$/);
  await expect(page.getByText('2.586,42')).toBeVisible();
  await expect(historyRows(page)).toHaveCount(10);

  const filters = page.getByRole('group', { name: 'Filtrar transações' });
  await filters.getByRole('button', { name: 'Falhas' }).click();
  await expect(historyRows(page)).toHaveCount(1);
  await expect(historyRows(page)).toContainText('falhou');
  await filters.getByRole('button', { name: 'Entradas' }).click();
  await expect(historyRows(page)).toHaveCount(3);
  await filters.getByRole('button', { name: 'Todas' }).click();

  await page.getByRole('button', { name: 'Carregar mais' }).click();
  await expect(historyRows(page)).toHaveCount(20);
  await page.getByRole('button', { name: 'Carregar mais' }).click();
  await expect(historyRows(page)).toHaveCount(24);
  await expect(page.getByRole('button', { name: 'Carregar mais' })).toBeHidden();

  // A conta consultada vira busca recente na home
  await page.getByRole('link', { name: 'SolScope, início' }).click();
  await expect(page.getByRole('heading', { name: 'Buscas recentes' })).toBeVisible();
});

test('busca global com Ctrl K abre uma transação que falhou', async ({ page }) => {
  await page.goto('/');
  await expect(heading(page, /A rede Solana/)).toBeVisible();
  await page.keyboard.press('Control+k');

  const dialog = page.getByRole('dialog', { name: 'Buscar na rede' });
  const field = dialog.getByRole('textbox');
  await expect(field).toBeFocused();
  await field.fill(historySignature('devnet', WALLET, 3));
  await field.press('Enter');

  await expect(dialog).toBeHidden();
  await expect(page.getByText('Falhou', { exact: true })).toBeVisible();
  await expect(page.getByRole('alert')).toContainText('InstructionError');
  await expect(page.getByLabel('Logs do programa')).toContainText('slippage tolerance exceeded');
});

test('Escape fecha a busca global', async ({ page }) => {
  await page.goto('/');
  const trigger = page.getByRole('button', { name: /Buscar endereço ou transação/ });
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Buscar na rede' });
  await expect(dialog.getByRole('textbox')).toBeFocused();

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
});

test('botão de transação de exemplo abre o detalhe', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Ver transação de exemplo' }).click();

  await expect(page).toHaveURL(`/tx/${signatureOf(`devnet:${PROGRAMS.token}:0`)}?cluster=devnet`);
  await expect(page.getByText('Confirmada', { exact: true })).toBeVisible();
});
