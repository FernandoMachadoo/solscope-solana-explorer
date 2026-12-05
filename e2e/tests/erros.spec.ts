import {
  BROKEN_HISTORY,
  EMPTY_ACCOUNT,
  historySignature,
  UNKNOWN_SIGNATURE,
  WALLET,
} from '../server/fixtures.js';
import { API, card, expect, heading, historyRows, test } from './support.js';

const UNREACHABLE = 'Não foi possível falar com a API';

test('busca inválida na home avisa sem navegar', async ({ page }) => {
  await page.goto('/');
  const field = page.getByRole('searchbox', { name: 'Endereço ou assinatura de transação' });
  await field.fill('isso não é um endereço');
  await field.press('Enter');

  await expect(page.getByRole('alert')).toHaveText(
    'Informe um endereço ou uma assinatura de transação válidos.',
  );
  await expect(page).toHaveURL('/?cluster=devnet');
});

test('rota desconhecida avisa que a página não existe', async ({ page }) => {
  await page.goto('/nao/existe');

  await expect(heading(page, 'Página não encontrada')).toBeVisible();
  await expect(page).toHaveTitle('Página não encontrada · SolScope');
  await page.getByRole('link', { name: 'Ir para o início' }).click();
  await expect(heading(page, /A rede Solana/)).toBeFocused();
});

test('endereço inválido no link', async ({ page }) => {
  await page.goto('/conta/abc');

  await expect(page.getByRole('alert')).toContainText('Endereço inválido');
  await page.getByRole('link', { name: 'Ir para o início' }).click();
  await expect(heading(page, /A rede Solana/)).toBeVisible();
});

test('assinatura inválida no link', async ({ page }) => {
  await page.goto('/tx/abc');

  await expect(page.getByRole('alert')).toContainText('Assinatura de transação inválida');
});

test('transação inexistente (404 da API)', async ({ page }) => {
  const response = page.waitForResponse((r) => r.url().startsWith(`${API}/api/transactions/`));
  await page.goto(`/tx/${UNKNOWN_SIGNATURE}`);

  expect((await response).status()).toBe(404);
  await expect(page.getByRole('alert')).toContainText('Transação não encontrada neste cluster.');
  await expect(page.getByRole('button', { name: 'Tentar novamente' })).toBeVisible();
});

test('transação de uma rede não existe na outra', async ({ page }) => {
  await page.goto(`/tx/${historySignature('devnet', WALLET, 0)}?cluster=mainnet-beta`);
  await expect(page.getByRole('alert')).toContainText('Transação não encontrada neste cluster.');

  await page.getByRole('group', { name: 'Rede' }).getByRole('button', { name: 'Devnet' }).click();
  await expect(page.getByText('Confirmada', { exact: true })).toBeVisible();
  await expect(page.getByRole('alert')).toBeHidden();
});

test('conta sem atividade', async ({ page }) => {
  await page.goto(`/conta/${EMPTY_ACCOUNT}`);

  await expect(page.getByText('Sem atividade · Devnet')).toBeVisible();
  await expect(card(page, 'Saldo').locator('strong')).toHaveText(/^\s*0 SOL\s*$/);
  await expect(page.getByText('Nenhuma transação encontrada nesta rede.')).toBeVisible();
});

test('falha só no histórico mantém o saldo na tela', async ({ page }) => {
  await page.goto(`/conta/${BROKEN_HISTORY}`);

  await expect(card(page, 'Saldo')).toContainText('3,5 SOL');
  await expect(page.getByRole('alert')).toContainText('Não foi possível consultar a rede Solana.');
  await expect(card(page, 'Recebido')).toContainText('Histórico indisponível');
  await expect(card(page, 'Recebido').locator('strong')).toHaveText('—');
});

test.describe('API fora do ar', () => {
  const outage = (url: URL) => url.origin === API;

  test('home avisa e se recupera com "Tentar novamente"', async ({ page }) => {
    await page.route(outage, (route) => route.abort('connectionrefused'));
    await page.goto('/');

    const notice = page.getByRole('alert').filter({ hasText: UNREACHABLE });
    await expect(notice).toBeVisible();
    await expect(page.getByText('Devnet indisponível')).toBeVisible();

    await page.unroute(outage);
    await page.getByRole('button', { name: 'Tentar novamente' }).click();
    await expect(page.getByText('Devnet ao vivo')).toBeVisible();
    await expect(notice).toBeHidden();
  });

  test('conta recupera resumo e histórico', async ({ page }) => {
    await page.route(outage, (route) => route.abort('connectionrefused'));
    await page.goto(`/conta/${WALLET}`);

    const alerts = page.getByRole('alert').filter({ hasText: UNREACHABLE });
    await expect(alerts).toHaveCount(2);

    await page.unroute(outage);
    await alerts.first().getByRole('button', { name: 'Tentar novamente' }).click();
    await expect(card(page, 'Saldo')).toContainText('148,2359 SOL');
    await expect(alerts).toHaveCount(1);
    await alerts.getByRole('button', { name: 'Tentar novamente' }).click();
    await expect(historyRows(page)).toHaveCount(10);
    await expect(alerts).toHaveCount(0);
  });

  test('transação recupera o detalhe', async ({ page }) => {
    await page.route(outage, (route) => route.abort('connectionrefused'));
    await page.goto(`/tx/${historySignature('devnet', WALLET, 0)}`);

    const alert = page.getByRole('alert').filter({ hasText: UNREACHABLE });
    await expect(alert).toBeVisible();

    await page.unroute(outage);
    await alert.getByRole('button', { name: 'Tentar novamente' }).click();
    await expect(page.getByText('Confirmada', { exact: true })).toBeVisible();
    await expect(alert).toBeHidden();
  });
});
