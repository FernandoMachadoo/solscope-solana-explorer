import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Keypair, LAMPORTS_PER_SOL, SystemProgram } from '@solana/web3.js';
import type { ParsedTransactionWithMeta } from '@solana/web3.js';
import { detail, fromSignature, summarize } from './summarize.js';

const sender = Keypair.generate().publicKey;
const receiver = Keypair.generate().publicKey;

function transfer(overrides: Partial<NonNullable<ParsedTransactionWithMeta['meta']>> = {}) {
  return {
    slot: 42,
    blockTime: 1_700_000_000,
    transaction: {
      signatures: ['assinatura'],
      message: {
        accountKeys: [
          { pubkey: sender, signer: true, writable: true },
          { pubkey: receiver, signer: false, writable: true },
        ],
        instructions: [
          {
            programId: SystemProgram.programId,
            program: 'system',
            parsed: { type: 'transfer', info: {} },
          },
        ],
      },
    },
    meta: {
      err: null,
      fee: 5000,
      preBalances: [2 * LAMPORTS_PER_SOL, 0],
      postBalances: [LAMPORTS_PER_SOL - 5000, LAMPORTS_PER_SOL],
      logMessages: ['Program log'],
      ...overrides,
    },
  } as unknown as ParsedTransactionWithMeta;
}

test('marca saída para quem enviou, incluindo a taxa', () => {
  const summary = summarize(transfer(), sender.toBase58());
  assert.equal(summary.direction, 'out');
  assert.equal(summary.changeSol, -1.000005);
  assert.equal(summary.feeSol, 0.000005);
});

test('marca entrada para quem recebeu', () => {
  const summary = summarize(transfer(), receiver.toBase58());
  assert.equal(summary.direction, 'in');
  assert.equal(summary.changeSol, 1);
});

test('endereço fora da transação não tem variação', () => {
  const summary = summarize(transfer(), Keypair.generate().publicKey.toBase58());
  assert.equal(summary.direction, 'none');
  assert.equal(summary.changeSol, 0);
});

test('traduz programas conhecidos', () => {
  assert.deepEqual(summarize(transfer(), sender.toBase58()).programs, ['System']);
});

test('resumo parcial preserva o que a assinatura informa', () => {
  const summary = fromSignature({
    signature: 'assinatura',
    slot: 42,
    blockTime: 1_700_000_000,
    err: { InstructionError: [0, 'Custom'] },
    memo: null,
  });

  assert.equal(summary.partial, true);
  assert.equal(summary.success, false);
  assert.equal(summary.direction, 'none');
  assert.equal(summary.blockTime, 1_700_000_000);
});

test('detalhe expõe falha e lista apenas contas alteradas', () => {
  const failed = detail(
    transfer({
      err: { InstructionError: [0, 'Custom'] },
      preBalances: [LAMPORTS_PER_SOL, 0],
      postBalances: [LAMPORTS_PER_SOL - 5000, 0],
    }),
  );

  assert.equal(failed.success, false);
  assert.match(failed.error ?? '', /InstructionError/);
  assert.equal(failed.balanceChanges.length, 1);
  assert.equal(failed.instructions[0].type, 'transfer');
});
