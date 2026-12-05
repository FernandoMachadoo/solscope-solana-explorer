import { LAMPORTS_PER_SOL } from '@solana/web3.js';
import type {
  ConfirmedSignatureInfo,
  ParsedInstruction,
  ParsedTransactionWithMeta,
  PartiallyDecodedInstruction,
} from '@solana/web3.js';

export type TxDirection = 'in' | 'out' | 'none';

export interface TxSummary {
  signature: string;
  slot: number;
  blockTime: number | null;
  success: boolean;
  feeSol: number;
  changeSol: number;
  direction: TxDirection;
  programs: string[];
  /** true quando só há os dados da assinatura: taxa, variação e programas são desconhecidos */
  partial: boolean;
}

export interface TxInstruction {
  program: string;
  type: string | null;
}

export interface TxBalanceChange {
  address: string;
  changeSol: number;
  signer: boolean;
}

export interface TxDetail extends Omit<TxSummary, 'changeSol' | 'direction' | 'partial'> {
  error: string | null;
  instructions: TxInstruction[];
  balanceChanges: TxBalanceChange[];
  logs: string[];
  /** Presente quando os logs foram cortados */
  logsTruncated?: boolean;
}

const MAX_LOG_LINES = 200;
const MAX_LOG_LINE_LENGTH = 1000;

const KNOWN_PROGRAMS: Record<string, string> = {
  '11111111111111111111111111111111': 'System',
  TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA: 'Token',
  TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb: 'Token 2022',
  ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL: 'Associated Token',
  ComputeBudget111111111111111111111111111111: 'Compute Budget',
  Vote111111111111111111111111111111111111111: 'Vote',
  Stake11111111111111111111111111111111111111: 'Stake',
  MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr: 'Memo',
};

const lamportsToSol = (lamports: number) => lamports / LAMPORTS_PER_SOL;

export function programName(programId: string): string {
  return KNOWN_PROGRAMS[programId] ?? programId;
}

function instructionsOf(
  tx: ParsedTransactionWithMeta,
): (ParsedInstruction | PartiallyDecodedInstruction)[] {
  return tx.transaction.message.instructions;
}

function programsOf(tx: ParsedTransactionWithMeta): string[] {
  const names = instructionsOf(tx).map((ix) => programName(ix.programId.toBase58()));
  return [...new Set(names)];
}

function baseFields(tx: ParsedTransactionWithMeta) {
  return {
    signature: tx.transaction.signatures[0],
    slot: tx.slot,
    blockTime: tx.blockTime ?? null,
    success: tx.meta?.err == null,
    feeSol: lamportsToSol(tx.meta?.fee ?? 0),
    programs: programsOf(tx),
  };
}

export function summarize(tx: ParsedTransactionWithMeta, address: string): TxSummary {
  const index = tx.transaction.message.accountKeys.findIndex(
    (key) => key.pubkey.toBase58() === address,
  );
  const pre = tx.meta?.preBalances[index] ?? 0;
  const post = tx.meta?.postBalances[index] ?? 0;
  const change = index >= 0 ? post - pre : 0;

  return {
    ...baseFields(tx),
    changeSol: lamportsToSol(change),
    direction: change > 0 ? 'in' : change < 0 ? 'out' : 'none',
    partial: false,
  };
}

export function fromSignature(info: ConfirmedSignatureInfo): TxSummary {
  return {
    signature: info.signature,
    slot: info.slot,
    blockTime: info.blockTime ?? null,
    success: info.err === null,
    feeSol: 0,
    changeSol: 0,
    direction: 'none',
    programs: [],
    partial: true,
  };
}

/** Descarta o que a API nunca lê, para cada entrada do cache ocupar menos memória. */
export function compact(tx: ParsedTransactionWithMeta): ParsedTransactionWithMeta {
  if (!tx.meta) return tx;
  const { err, fee, preBalances, postBalances, logMessages } = tx.meta;
  return { ...tx, meta: { err, fee, preBalances, postBalances, logMessages } };
}

function limitedLogs(lines: string[]) {
  const truncated =
    lines.length > MAX_LOG_LINES || lines.some((line) => line.length > MAX_LOG_LINE_LENGTH);
  return {
    logs: lines.slice(0, MAX_LOG_LINES).map((line) => line.slice(0, MAX_LOG_LINE_LENGTH)),
    ...(truncated && { logsTruncated: true }),
  };
}

export function detail(tx: ParsedTransactionWithMeta): TxDetail {
  const balanceChanges = tx.transaction.message.accountKeys
    .map((key, index) => ({
      address: key.pubkey.toBase58(),
      signer: key.signer,
      changeSol: lamportsToSol(
        (tx.meta?.postBalances[index] ?? 0) - (tx.meta?.preBalances[index] ?? 0),
      ),
    }))
    .filter((change) => change.changeSol !== 0);

  return {
    ...baseFields(tx),
    error: tx.meta?.err ? JSON.stringify(tx.meta.err) : null,
    instructions: instructionsOf(tx).map((ix) => ({
      program: programName(ix.programId.toBase58()),
      type: 'parsed' in ix ? (ix.parsed?.type ?? null) : null,
    })),
    balanceChanges,
    ...limitedLogs(tx.meta?.logMessages ?? []),
  };
}
