import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { EpochInfo, PerfSample } from '@solana/web3.js';
import { toNetworkStats } from './network.js';

const epoch: EpochInfo = {
  epoch: 700,
  slotIndex: 108_000,
  slotsInEpoch: 432_000,
  absoluteSlot: 300_000_000,
  blockHeight: 280_000_000,
};

function sample(
  slot: number,
  numTransactions: number,
  numSlots = 150,
  samplePeriodSecs = 60,
): PerfSample {
  return { slot, numTransactions, numSlots, samplePeriodSecs };
}

test('coloca a série em ordem cronológica e usa a amostra mais nova como TPS atual', () => {
  const stats = toNetworkStats(
    'devnet',
    [sample(300, 180_000), sample(200, 120_000), sample(100, 60_000)],
    epoch,
  );

  assert.deepEqual(
    stats.series.map((point) => point.slot),
    [100, 200, 300],
  );
  assert.equal(stats.tps, 3000);
  assert.equal(stats.tpsPeak, 3000);
});

test('calcula tempo de slot, progresso e tempo restante da época', () => {
  const stats = toNetworkStats('devnet', [sample(100, 60_000)], epoch);

  assert.equal(stats.slotMs, 400);
  assert.equal(stats.epochProgressPct, 25);
  assert.equal(stats.epochSecondsLeft, 129_600);
});

test('ignora amostras sem período, que causariam divisão por zero', () => {
  const stats = toNetworkStats('devnet', [sample(100, 500, 0, 0)], epoch);

  assert.equal(stats.series.length, 0);
  assert.equal(stats.tps, 0);
  assert.equal(stats.slotMs, 0);
});
