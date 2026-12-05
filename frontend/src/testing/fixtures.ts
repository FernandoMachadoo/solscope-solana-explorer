import {
  AccountOverview,
  HistoryPage,
  NetworkStats,
  TxDetail,
  TxSummary,
} from '../app/core/models';

export const ADDRESS_A = 'Vote111111111111111111111111111111111111111';
export const ADDRESS_B = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';

export function signatureOf(char: string): string {
  return char.repeat(88);
}

export function networkStats(slot = 1000): NetworkStats {
  return {
    cluster: 'devnet',
    slot,
    blockHeight: 900,
    epoch: 10,
    slotIndex: 50,
    slotsInEpoch: 100,
    epochProgressPct: 50,
    epochSecondsLeft: 60,
    tps: 2000,
    tpsPeak: 3000,
    slotMs: 400,
    series: [
      { slot: slot - 1, tps: 1900 },
      { slot, tps: 2000 },
    ],
  };
}

export function overview(address: string): AccountOverview {
  return {
    address,
    cluster: 'devnet',
    balanceSol: 1,
    exists: true,
    executable: false,
    owner: null,
    tokens: [],
  };
}

export function transaction(signature: string): TxSummary {
  return {
    signature,
    slot: 1,
    blockTime: null,
    success: true,
    feeSol: 0.000005,
    changeSol: 1,
    direction: 'in',
    programs: ['System'],
    partial: false,
  };
}

export function page(signatures: string[], nextBefore: string | null = null): HistoryPage {
  return { items: signatures.map(transaction), nextBefore };
}

export function txDetail(signature: string): TxDetail {
  return {
    signature,
    slot: 1,
    blockTime: null,
    success: true,
    feeSol: 0.000005,
    programs: ['System'],
    error: null,
    instructions: [],
    balanceChanges: [],
    logs: [],
  };
}
