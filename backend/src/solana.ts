import { Connection, LAMPORTS_PER_SOL, PublicKey } from '@solana/web3.js';
import type { ConfirmedSignatureInfo, ParsedTransactionWithMeta } from '@solana/web3.js';
import { TtlCache } from './cache.js';
import type { Cluster } from './config.js';
import { logError } from './log.js';
import { toNetworkStats } from './network.js';
import type { NetworkStats } from './network.js';
import { isRateLimited, withRetry } from './retry.js';
import { createRpcFetch, RpcBudget, RpcBusyError, RpcTimeoutError } from './rpc.js';
import { compact, detail, fromSignature, summarize } from './summarize.js';
import type { TxDetail, TxSummary } from './summarize.js';
import { aggregateTokens, MAX_TOKENS, TOKEN_PROGRAMS } from './tokens.js';
import type { TokenBalance } from './tokens.js';

// A RPC pública devolve 429 com facilidade; poucas chamadas simultâneas evitam o bloqueio
const RPC_CONCURRENCY = 2;
const PERFORMANCE_SAMPLES = 40;
/** Fichas que o histórico não consome, para rede, saldo e detalhe continuarem respondendo */
const HISTORY_RESERVE = 10;
const ACCOUNT_TTL_MS = 15_000;
const DEGRADED_ACCOUNT_TTL_MS = 3_000;
const TX_TTL_MS = 10 * 60_000;
const MISSING_TX_TTL_MS = 10_000;

export interface AccountOverview {
  address: string;
  cluster: Cluster;
  balanceSol: number;
  exists: boolean;
  executable: boolean;
  owner: string | null;
  tokens: TokenBalance[];
  /** Presente quando a consulta de tokens falhou total ou parcialmente */
  tokensUnavailable?: boolean;
  /** Presente quando a lista foi cortada; `tokenCount` traz o total */
  tokensTruncated?: boolean;
  tokenCount?: number;
}

export interface HistoryPage {
  items: TxSummary[];
  nextBefore: string | null;
}

export type RpcClient = Pick<
  Connection,
  | 'getRecentPerformanceSamples'
  | 'getEpochInfo'
  | 'getAccountInfoAndContext'
  | 'getParsedTokenAccountsByOwner'
  | 'getSignaturesForAddress'
  | 'getParsedTransaction'
>;

export interface RpcAccess {
  client: RpcClient;
  budget?: RpcBudget;
}

export interface SolanaService {
  getNetwork(cluster: Cluster): Promise<NetworkStats>;
  getAccount(cluster: Cluster, address: string): Promise<AccountOverview>;
  getHistory(
    cluster: Cluster,
    address: string,
    limit: number,
    before?: string,
  ): Promise<HistoryPage>;
  getTransaction(cluster: Cluster, signature: string): Promise<TxDetail | null>;
}

export interface RpcSettings {
  rpcUrls: Record<Cluster, string>;
  rpcTimeoutMs: number;
  rpcCallsPer10s: number;
}

export function connectRpc(settings: RpcSettings): (cluster: Cluster) => RpcAccess {
  const access = new Map<Cluster, RpcAccess>();
  return (cluster) => {
    let entry = access.get(cluster);
    if (!entry) {
      const budget = new RpcBudget(settings.rpcCallsPer10s);
      const client = new Connection(settings.rpcUrls[cluster], {
        commitment: 'confirmed',
        disableRetryOnRateLimit: true,
        fetch: createRpcFetch(budget, settings.rpcTimeoutMs),
      });
      entry = { client, budget };
      access.set(cluster, entry);
    }
    return entry;
  };
}

/** Erros em que insistir nas próximas transações só atrasaria a resposta */
function isRpcExhausted(error: unknown): boolean {
  return isRateLimited(error) || error instanceof RpcBusyError || error instanceof RpcTimeoutError;
}

async function mapLimited<T, R>(
  items: T[],
  limit: number,
  task: (item: T) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await task(items[index]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

export function createSolanaService(rpc: (cluster: Cluster) => RpcAccess): SolanaService {
  const accounts = new TtlCache<AccountOverview>(ACCOUNT_TTL_MS, 500);
  // Compartilhado por todos os visitantes: a carga na RPC não cresce com o número de telas abertas
  const networkStats = new TtlCache<NetworkStats>(8_000, 2);
  const signaturePages = new TtlCache<ConfirmedSignatureInfo[]>(5_000, 500);
  // Transação finalizada é imutável; o limite de entradas é o que segura a memória
  const transactions = new TtlCache<ParsedTransactionWithMeta | null>(TX_TTL_MS, 500);
  // Separado para que consultas a assinaturas inexistentes não expulsem transações reais
  const missing = new TtlCache<true>(MISSING_TX_TTL_MS, 1000);

  async function fetchTransaction(
    cluster: Cluster,
    signature: string,
  ): Promise<ParsedTransactionWithMeta | null> {
    const key = `${cluster}:${signature}`;
    if (missing.get(key)) return null;

    return transactions.getOrLoad(
      key,
      async () => {
        const tx = await withRetry(() =>
          rpc(cluster).client.getParsedTransaction(signature, {
            maxSupportedTransactionVersion: 0,
          }),
        );
        if (tx) return compact(tx);
        missing.set(key, true);
        return null;
      },
      (tx) => (tx ? TX_TTL_MS : 0),
    );
  }

  function hasHistoryHeadroom(cluster: Cluster): boolean {
    const budget = rpc(cluster).budget;
    return !budget || budget.available() > HISTORY_RESERVE;
  }

  async function loadTokens(client: RpcClient, owner: PublicKey) {
    const results = await Promise.allSettled(
      TOKEN_PROGRAMS.map((programId) =>
        withRetry(() => client.getParsedTokenAccountsByOwner(owner, { programId })),
      ),
    );
    const entries = results.flatMap((result) => {
      if (result.status === 'fulfilled') return result.value.value;
      logError('tokens', result.reason);
      return [];
    });
    return {
      tokens: aggregateTokens(entries),
      failed: results.some((result) => result.status === 'rejected'),
    };
  }

  return {
    getNetwork(cluster) {
      return networkStats.getOrLoad(cluster, async () => {
        const { client } = rpc(cluster);
        const [samples, epoch] = await Promise.all([
          withRetry(() => client.getRecentPerformanceSamples(PERFORMANCE_SAMPLES)),
          withRetry(() => client.getEpochInfo()),
        ]);
        return toNetworkStats(cluster, samples, epoch);
      });
    },

    getAccount(cluster, address) {
      return accounts.getOrLoad(
        `${cluster}:${address}`,
        async () => {
          const { client } = rpc(cluster);
          const publicKey = new PublicKey(address);
          const [{ value: info }, { tokens, failed }] = await Promise.all([
            // getAccountInfo embrulha o erro original em texto; esta variante preserva o tipo
            withRetry(() => client.getAccountInfoAndContext(publicKey)),
            loadTokens(client, publicKey),
          ]);

          return {
            address,
            cluster,
            balanceSol: (info?.lamports ?? 0) / LAMPORTS_PER_SOL,
            exists: info !== null,
            executable: info?.executable ?? false,
            owner: info?.owner.toBase58() ?? null,
            tokens: tokens.slice(0, MAX_TOKENS),
            ...(failed && { tokensUnavailable: true }),
            ...(tokens.length > MAX_TOKENS && { tokensTruncated: true, tokenCount: tokens.length }),
          };
        },
        (account) => (account.tokensUnavailable ? DEGRADED_ACCOUNT_TTL_MS : ACCOUNT_TTL_MS),
      );
    },

    async getHistory(cluster, address, limit, before) {
      const signatures = await signaturePages.getOrLoad(
        `${cluster}:${address}:${limit}:${before ?? ''}`,
        () =>
          withRetry(() =>
            rpc(cluster).client.getSignaturesForAddress(new PublicKey(address), { limit, before }),
          ),
      );

      // Depois que a RPC se esgota, o resto da página sai só com o que já está em cache
      let exhausted = false;
      let failure: unknown;
      const items = await mapLimited(signatures, RPC_CONCURRENCY, async (info) => {
        const cached = transactions.get(`${cluster}:${info.signature}`);
        if (!cached && (exhausted || !hasHistoryHeadroom(cluster))) {
          return fromSignature(info);
        }
        try {
          const tx = cached ?? (await fetchTransaction(cluster, info.signature));
          return tx ? summarize(tx, address) : fromSignature(info);
        } catch (error) {
          if (isRpcExhausted(error)) exhausted = true;
          failure = error;
          return fromSignature(info);
        }
      });
      // Uma linha de log por página, não por transação
      if (failure) logError('history', failure);

      return {
        items,
        nextBefore:
          signatures.length === limit ? signatures[signatures.length - 1].signature : null,
      };
    },

    async getTransaction(cluster, signature) {
      const tx = await fetchTransaction(cluster, signature);
      return tx ? detail(tx) : null;
    },
  };
}
