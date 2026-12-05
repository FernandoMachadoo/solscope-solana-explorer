import type { Page } from '@playwright/test';
import { historySignature, UNKNOWN_SIGNATURE, WALLET } from '../server/fixtures.js';
import { expect, heading, historyRows } from './support.js';

/** Telas auditadas por acessibilidade e largura, cada uma já com os dados carregados. */
export const SCREENS: { name: string; open: (page: Page) => Promise<void> }[] = [
  {
    name: 'home',
    open: async (page) => {
      await page.goto('/');
      await expect(page.getByText('Devnet ao vivo')).toBeVisible();
    },
  },
  {
    name: 'conta',
    open: async (page) => {
      await page.goto(`/conta/${WALLET}`);
      await expect(historyRows(page)).toHaveCount(10);
      await expect(page.getByText('2.586,42')).toBeVisible();
    },
  },
  {
    name: 'transação',
    open: async (page) => {
      await page.goto(`/tx/${historySignature('devnet', WALLET, 2)}`);
      await expect(page.getByText('Confirmada', { exact: true })).toBeVisible();
    },
  },
  {
    name: 'transação com falha',
    open: async (page) => {
      await page.goto(`/tx/${historySignature('devnet', WALLET, 3)}`);
      await expect(page.getByText('Falhou', { exact: true })).toBeVisible();
    },
  },
  {
    name: 'erro 404',
    open: async (page) => {
      await page.goto(`/tx/${UNKNOWN_SIGNATURE}`);
      await expect(page.getByRole('alert')).toBeVisible();
    },
  },
  {
    name: 'rota inexistente',
    open: async (page) => {
      await page.goto('/nao/existe');
      await expect(heading(page, 'Página não encontrada')).toBeVisible();
    },
  },
  {
    name: 'busca global',
    open: async (page) => {
      await page.goto('/');
      await expect(heading(page, /A rede Solana/)).toBeVisible();
      await page.keyboard.press('Control+k');
      await expect(page.getByRole('dialog')).toBeVisible();
    },
  },
];
