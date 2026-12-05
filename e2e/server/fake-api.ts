/**
 * Sobe a API real (createApp + createSolanaService) com uma RPC falsa no mesmo processo.
 * Nada sai para a internet.
 */
import { createApp } from '../../backend/src/app.js';
import { createSolanaService } from '../../backend/src/solana.js';
import type { RpcClient } from '../../backend/src/solana.js';
import { BROKEN_HISTORY, buildData, CLUSTERS } from './fixtures.js';
import type { Cluster, ClusterData } from './fixtures.js';

const PORT = 3101;
const ORIGIN = 'http://localhost:4201';
// A suíte inteira sai de um só IP; o rate limit tem testes próprios no backend
const NO_LIMIT = 100_000;

type Key = { toBase58(): string };

function fakeRpc(data: ClusterData): RpcClient {
  const key = (value: string) => ({ toBase58: () => value });

  const methods = {
    getRecentPerformanceSamples: async (limit: number) => data.samples.slice(0, limit),
    getEpochInfo: async () => data.epoch,
    getAccountInfoAndContext: async (address: Key) => {
      const account = data.accounts.get(address.toBase58());
      return {
        context: { slot: data.epoch.absoluteSlot },
        value: account ? { ...account, owner: key(account.owner) } : null,
      };
    },
    getParsedTokenAccountsByOwner: async (owner: Key, filter: { programId: Key }) => ({
      context: { slot: data.epoch.absoluteSlot },
      value: (data.tokens.get(owner.toBase58()) ?? [])
        .filter((token) => token.program === filter.programId.toBase58())
        .map(({ mint, amount, decimals }) => ({
          account: {
            data: { parsed: { info: { mint, tokenAmount: { uiAmount: amount, decimals } } } },
          },
        })),
    }),
    getSignaturesForAddress: async (
      address: Key,
      { limit, before }: { limit: number; before?: string },
    ) => {
      if (address.toBase58() === BROKEN_HISTORY) throw new Error('falha simulada no histórico');
      const history = data.histories.get(address.toBase58()) ?? [];
      const start = before ? history.findIndex((item) => item.signature === before) + 1 : 0;
      return history.slice(start, start + limit);
    },
    getParsedTransaction: async (signature: string) => data.transactions.get(signature) ?? null,
  };

  // Só os campos que a API lê são simulados, não os tipos completos do web3.js
  return methods as unknown as RpcClient;
}

const data = buildData();
const clients = Object.fromEntries(
  CLUSTERS.map((cluster) => [cluster, fakeRpc(data[cluster])]),
) as Record<Cluster, RpcClient>;

createApp({
  service: createSolanaService((cluster) => ({ client: clients[cluster] })),
  corsOrigins: [ORIGIN],
  apiLimit: NO_LIMIT,
  accountLimit: NO_LIMIT,
  historyLimit: NO_LIMIT,
}).listen(PORT, 'localhost', (error?: Error) => {
  if (error) {
    console.error(error.message);
    process.exit(1);
  }
  console.log(`API falsa em http://localhost:${PORT}`);
});
