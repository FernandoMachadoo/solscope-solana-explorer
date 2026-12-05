export type Cluster = 'devnet' | 'mainnet-beta';
export type TxDirection = 'in' | 'out' | 'none';

export interface TpsPoint {
  slot: number;
  tps: number;
}

export interface NetworkStats {
  cluster: Cluster;
  slot: number;
  blockHeight: number | null;
  epoch: number;
  slotIndex: number;
  slotsInEpoch: number;
  epochProgressPct: number;
  epochSecondsLeft: number;
  tps: number;
  tpsPeak: number;
  slotMs: number;
  series: TpsPoint[];
}

export interface TokenBalance {
  mint: string;
  amount: number;
  decimals: number;
}

export interface AccountOverview {
  address: string;
  cluster: Cluster;
  balanceSol: number;
  exists: boolean;
  executable: boolean;
  owner: string | null;
  tokens: TokenBalance[];
  /** A consulta de tokens falhou total ou parcialmente. */
  tokensUnavailable?: boolean;
  /** A lista foi cortada; `tokenCount` traz o total. */
  tokensTruncated?: boolean;
  tokenCount?: number;
}

export interface TxSummary {
  signature: string;
  slot: number;
  blockTime: number | null;
  success: boolean;
  feeSol: number;
  changeSol: number;
  direction: TxDirection;
  programs: string[];
  partial: boolean;
}

export interface HistoryPage {
  items: TxSummary[];
  nextBefore: string | null;
}

export interface TxDetail {
  signature: string;
  slot: number;
  blockTime: number | null;
  success: boolean;
  feeSol: number;
  programs: string[];
  error: string | null;
  instructions: { program: string; type: string | null }[];
  balanceChanges: { address: string; changeSol: number; signer: boolean }[];
  logs: string[];
  logsTruncated?: boolean;
}
