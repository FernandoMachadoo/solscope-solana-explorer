import { clusterApiUrl } from '@solana/web3.js';

export const CLUSTERS = ['devnet', 'mainnet-beta'] as const;
export type Cluster = (typeof CLUSTERS)[number];

function positiveInt(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

export const config = {
  port: positiveInt(process.env.PORT, 3101),
  corsOrigins: (process.env.CORS_ORIGINS || 'http://localhost:4201')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  rpcUrls: {
    devnet: process.env.RPC_URL_DEVNET || clusterApiUrl('devnet'),
    'mainnet-beta': process.env.RPC_URL_MAINNET || clusterApiUrl('mainnet-beta'),
  } satisfies Record<Cluster, string>,
  rpcTimeoutMs: positiveInt(process.env.RPC_TIMEOUT_MS, 8000),
  /** Teto de chamadas por cluster a cada 10 s, somando todos os visitantes */
  rpcCallsPer10s: positiveInt(process.env.RPC_MAX_CALLS_PER_10S, 60),
};
