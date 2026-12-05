import { PublicKey } from '@solana/web3.js';
import type { AccountInfo, ParsedAccountData } from '@solana/web3.js';

export interface TokenBalance {
  mint: string;
  amount: number;
  decimals: number;
}

export const TOKEN_PROGRAMS = [
  new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'),
  new PublicKey('TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'),
];

/** Carteiras podem ter milhares de contas de token; a resposta leva só as maiores */
export const MAX_TOKENS = 100;

/** Um dono pode ter várias contas do mesmo mint: somamos numa linha só. */
export function aggregateTokens(
  entries: { account: AccountInfo<ParsedAccountData> }[],
): TokenBalance[] {
  const byMint = new Map<string, TokenBalance>();
  for (const { account } of entries) {
    const info = account.data.parsed?.info;
    if (!info?.mint || !info.tokenAmount) continue;
    const { mint, tokenAmount } = info;
    const amount: number = tokenAmount.uiAmount ?? 0;
    if (amount <= 0) continue;

    const current = byMint.get(mint);
    if (current) {
      // toFixed limpa o resíduo de ponto flutuante da soma
      current.amount = Number((current.amount + amount).toFixed(Math.min(current.decimals, 20)));
    } else {
      byMint.set(mint, { mint, amount, decimals: tokenAmount.decimals });
    }
  }
  return [...byMint.values()].sort((a, b) => b.amount - a.amount);
}
